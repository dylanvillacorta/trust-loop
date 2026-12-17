// Entrada Electron para capturas programáticas: redirige appData, userData y TRUSTLOOP_DATA_DIR
// a un directorio temporal en os.tmpdir(), carga el proceso principal compilado y recorre todas las pantallas.
/* eslint-disable @typescript-eslint/no-var-requires */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const profile = process.env.TRUSTLOOP_SHOTS_PROFILE;
const outDir = process.env.TRUSTLOOP_SHOTS_OUT;

if (!profile || !outDir) {
  console.error('Lance este archivo mediante scripts/capture-screenshots.mjs');
  process.exit(1);
}

const dataDir = process.env.TRUSTLOOP_DATA_DIR || path.join(profile, 'Local', 'TrustLoop');
process.env.TRUSTLOOP_DATA_DIR = dataDir;

app.setPath('appData', path.join(profile, 'Roaming'));
app.setPath('userData', path.join(profile, 'Roaming', 'TrustLoop'));

app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('force-device-scale-factor', '1');

require(path.join(__dirname, '..', 'dist-electron', 'electron', 'main.js'));
const { PARTNER_STYLE_BY_ID } = require(path.join(__dirname, '..', 'dist-electron', 'src', 'shared', 'styles.js'));

const W = 1920;
const H = 1080;
const FIXED_SEED = 20260417;
const MAIN_TIMEOUT_MS = 160_000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function predictPartnerChoice(encounter, previousStudentChoices, roundNumber) {
  switch (encounter.style) {
    case 'always_cooperate':
      return 'cooperate';
    case 'reciprocal':
      if (roundNumber === 1 || previousStudentChoices.length === 0) {
        return 'cooperate';
      }
      return previousStudentChoices[previousStudentChoices.length - 1];
    case 'opportunist':
      return roundNumber === 2 || roundNumber === 4 ? 'protect' : 'cooperate';
    case 'grudger':
      return previousStudentChoices.includes('protect') ? 'protect' : 'cooperate';
    case 'random':
      return encounter.randomPlan[roundNumber - 1];
    case 'switcher':
      return roundNumber <= 2 ? 'cooperate' : 'protect';
    default:
      throw new Error(`Estilo desconocido: ${encounter.style}`);
  }
}

async function run() {
  await app.whenReady();

  let win;
  const t0 = Date.now();
  while (!(win = BrowserWindow.getAllWindows()[0])) {
    if (Date.now() - t0 > 15000) {
      throw new Error('Tiempo agotado esperando la ventana principal de Electron.');
    }
    await wait(50);
  }

  const wc = win.webContents;
  if (wc.isLoading()) {
    await new Promise((resolve) => wc.once('did-finish-load', resolve));
  }

  win.setContentSize(W, H);
  win.setResizable(false);
  win.center();
  win.show();
  win.focus();
  wc.setBackgroundThrottling(false);

  const js = (code) => wc.executeJavaScript(code, true);

  // Semilla fija solo en modo capturas para partidas deterministas
  await js(`(() => { window.__trustLoopFixedSeed = ${FIXED_SEED}; })()`);

  async function shot(name) {
    await js('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    await wait(150);
    wc.invalidate();
    await wait(150);
    let img = await wc.capturePage();
    const size = img.getSize();
    if (size.width !== W || size.height !== H) {
      img = img.resize({ width: W, height: H, quality: 'best' });
    }
    const png = img.toPNG();
    if (!png || png.length === 0) {
      throw new Error(`Captura vacía: ${name}`);
    }
    const targetPath = path.join(outDir, name);
    fs.writeFileSync(targetPath, png);
    console.log('captura:', name);
  }

  async function waitSelector(selector, timeout = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const ok = await js(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
      if (ok) return;
      await wait(50);
    }
    throw new Error(`Tiempo agotado esperando selector: ${selector}`);
  }

  async function waitText(text, timeout = 15000) {
    const start = Date.now();
    const needle = text.toUpperCase();
    while (Date.now() - start < timeout) {
      const ok = await js(
        `document.body.innerText.toUpperCase().includes(${JSON.stringify(needle)})`,
      );
      if (ok) return;
      await wait(50);
    }
    throw new Error(`Tiempo agotado esperando texto: ${text}`);
  }

  async function clickSelector(selector) {
    const ok = await js(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      el.click();
      return true;
    })()`);
    if (!ok) throw new Error(`No se encontró selector para clic: ${selector}`);
    await wait(150);
  }

  async function clickButtonByText(text) {
    const ok = await js(`(() => {
      const needle = ${JSON.stringify(text)}.toUpperCase();
      const buttons = [...document.querySelectorAll('button:not([disabled])')];
      const exact = buttons.find((b) => (b.innerText || '').trim().toUpperCase() === needle);
      const partial = exact || buttons.find((b) => (b.innerText || '').toUpperCase().includes(needle));
      if (!partial) return false;
      partial.click();
      return true;
    })()`);
    if (!ok) throw new Error(`No se encontró botón con texto: ${text}`);
    await wait(150);
  }

  async function clickDecisionButton(choice) {
    await wait(220);
    const label = choice === 'cooperate' ? 'Cooperar' : 'Protegerme';
    const ok = await js(`(() => {
      const needle = ${JSON.stringify(label)}.toUpperCase();
      const buttons = [...document.querySelectorAll('button.game-choice-btn:not([disabled])')];
      const target = buttons.find((b) => (b.innerText || '').toUpperCase().includes(needle));
      if (!target) return false;
      target.click();
      return true;
    })()`);
    if (!ok) throw new Error(`No se encontró botón de decisión: ${label}`);
    await wait(220);
  }

  async function selectGuessOption(styleId) {
    if (styleId === 'unsure') {
      await clickSelector('button.game-guess-unsure');
      return;
    }
    const styleName = PARTNER_STYLE_BY_ID[styleId].name;
    const ok = await js(`(() => {
      const needle = ${JSON.stringify(styleName)}.toUpperCase();
      const cards = [...document.querySelectorAll('button.game-guess-card')];
      const target = cards.find((b) => (b.innerText || '').toUpperCase().includes(needle));
      if (!target) return false;
      target.click();
      return true;
    })()`);
    if (!ok) throw new Error(`No se encontró opción de estilo: ${styleName}`);
    await wait(150);
  }

  async function setToggleRow(labelText, desiredChecked) {
    const ok = await js(`(() => {
      const needle = ${JSON.stringify(labelText)}.toUpperCase();
      const rows = [...document.querySelectorAll('.settings-row')];
      const row = rows.find((r) => (r.innerText || '').toUpperCase().includes(needle));
      const btn = row?.querySelector('button[role="switch"]');
      if (!btn) return false;
      const isChecked = btn.getAttribute('aria-checked') === 'true';
      if (isChecked !== ${Boolean(desiredChecked)}) {
        btn.click();
      }
      return true;
    })()`);
    if (!ok) throw new Error(`No se encontró interruptor: ${labelText}`);
    await wait(150);
  }

  async function focusInput(selector) {
    const ok = await js(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      el.focus();
      el.click();
      return true;
    })()`);
    if (!ok) throw new Error(`No se encontró input para enfocar: ${selector}`);
    await wait(120);
  }

  // 1. SPLASH (antes de los 2500 ms)
  await waitSelector('.splash-screen', 5000);
  await shot('01-splash.png');

  // 2. USER_SELECT vacío
  await waitSelector('input.text-input', 10000);
  await shot('02-user-select-vacio.png');

  // Crear dos perfiles locales para poblar la lista
  await focusInput('input.text-input');
  await wc.insertText('Estudiante 1');
  await wait(100);
  await clickButtonByText('Crear perfil');
  await waitText('Cambiar usuario');

  await clickButtonByText('Cambiar usuario');
  await waitSelector('input.text-input');
  await focusInput('input.text-input');
  await wc.insertText('Ana Gómez');
  await wait(100);
  await clickButtonByText('Crear perfil');
  await waitText('Cambiar usuario');

  // 3. USER_SELECT con perfiles
  await clickButtonByText('Cambiar usuario');
  await waitSelector('button[aria-label="Eliminar perfil Ana Gómez"]');
  await shot('03-user-select-con-perfiles.png');

  // 4. Diálogo eliminar perfil
  await clickSelector('button[aria-label="Eliminar perfil Ana Gómez"]');
  await waitSelector('[role="dialog"]');
  await shot('04-dialogo-eliminar-perfil.png');
  await clickButtonByText('Cancelar');
  await wait(120);

  // Entrar con Estudiante 1
  await js(`(() => {
    const items = [...document.querySelectorAll('.profile-item')];
    const target = items.find((i) => (i.innerText || '').includes('Estudiante 1'));
    target?.querySelector('button')?.click();
  })()`);
  await waitText('Jugar');

  // 5. MENU sin partida en curso
  await shot('05-menu-sin-partida.png');

  // 6-8. SETTINGS (normal, alto contraste, texto grande)
  await clickButtonByText('Configuración');
  await waitText('Se guarda al instante');
  await shot('06-settings-normal.png');

  await setToggleRow('Alto contraste', true);
  await shot('07-settings-alto-contraste.png');

  await setToggleRow('Alto contraste', false);
  await clickButtonByText('Grande');
  await wait(150);
  await shot('08-settings-texto-grande.png');

  // Restaurar texto normal y activar Reducir movimiento para capturas deterministas
  await clickButtonByText('Normal');
  await setToggleRow('Reducir movimiento', true);

  // 9-11. GUIDE (pasos 1, 2 y 3 desde Configuración)
  await clickButtonByText('Ver instrucciones');
  await waitText('Paso 1 de 3');
  await shot('09-guide-paso-1.png');

  await clickButtonByText('Siguiente');
  await waitText('Paso 2 de 3');
  await shot('10-guide-paso-2.png');

  await clickButtonByText('Siguiente');
  await waitText('Paso 3 de 3');
  await shot('11-guide-paso-3.png');

  // Volver a Ajustes y luego al Menú
  await clickSelector('button.btn-back');
  await waitText('Se guarda al instante');
  await clickSelector('button.btn-back');
  await waitText('Jugar');

  // Ir a Jugar -> GUIDE (primera vez) -> Omitir -> PRE
  await clickButtonByText('Jugar');
  await waitText('Paso 1 de 3');
  await clickButtonByText('Omitir');
  await waitText('¿CÓMO TE SIENTES?');

  // 12. PRE (autorreporte inicial)
  await js(`(() => {
    const groups = [...document.querySelectorAll('[role="radiogroup"]')];
    groups[0]?.querySelectorAll('button')[3]?.click();
    groups[1]?.querySelectorAll('button')[1]?.click();
  })()`);
  await wait(100);
  await shot('12-pre.png');

  await clickButtonByText('Empezar a jugar');
  await waitText('COMPAÑERO 1 DE 6');

  // Leer la partida creada para predecir jugadas y asegurar los 4 casos de result
  const matches1 = await js('window.trustLoopApi.getMatches()');
  const match1 = matches1.find((m) => m.status === 'in_progress');
  if (!match1) {
    throw new Error('No se encontró la partida en curso tras PRE.');
  }

  let capturedCC = false;
  let capturedCP = false;
  let capturedPC = false;
  let capturedPPBlock2 = false;
  let capturedDecide = false;
  let capturedGuess = false;
  let capturedMenuInProgress = false;

  for (let encIdx = 0; encIdx < match1.encounters.length; encIdx += 1) {
    const enc = match1.encounters[encIdx];

    if (enc.index === 3 && !capturedMenuInProgress) {
      // Pausar y salir al menú para capturar MENU con partida en curso y diálogo de nueva partida
      await waitText(`COMPAÑERO ${enc.index} DE 6`);
      await clickButtonByText('Pausar y salir al menú');
      await waitText('Continuar');
      await shot('19-menu-con-partida.png');
      capturedMenuInProgress = true;

      await clickButtonByText('Jugar');
      await waitSelector('[role="dialog"]');
      await shot('20-dialogo-nueva-partida.png');
      await clickButtonByText('Cancelar');
      await wait(120);

      await clickButtonByText('Continuar');
      await waitText(`COMPAÑERO ${enc.index} DE 6`);
    }

    if (enc.index === 1) {
      await shot('13-game-intro-bloque-1.png');
    } else if (enc.index === 4) {
      await waitText('BLOQUE 2');
      await shot('21-game-intro-bloque-2.png');
    }

    await wait(220);
    await clickButtonByText('Empezar a jugar');

    const studentChoices = [];
    for (let r = 1; r <= enc.roundsTotal; r += 1) {
      await waitSelector('button.game-choice-btn');
      if (!capturedDecide) {
        await shot('14-game-decide.png');
        capturedDecide = true;
      }

      const partnerChoice = predictPartnerChoice(enc, studentChoices, r);
      let studentChoice = 'cooperate';

      if (!capturedCC && partnerChoice === 'cooperate') {
        studentChoice = 'cooperate';
      } else if (!capturedPC && partnerChoice === 'cooperate' && enc.index >= 2) {
        studentChoice = 'protect';
      } else if (!capturedCP && partnerChoice === 'protect') {
        studentChoice = 'cooperate';
      } else if (enc.block === 2 && !capturedPPBlock2 && partnerChoice === 'protect') {
        studentChoice = 'protect';
      } else if (enc.block === 2 && !capturedPPBlock2 && enc.style === 'grudger' && r === 1) {
        // Provocar protección en grudger desde ronda 2
        studentChoice = 'protect';
      } else if (enc.block === 1 && !capturedCP && enc.style === 'reciprocal' && r === 1) {
        // Provocar protección en reciprocal en ronda 2 si aún falta (C, P)
        studentChoice = 'protect';
      } else {
        studentChoice = 'cooperate';
      }

      studentChoices.push(studentChoice);
      await clickDecisionButton(studentChoice);
      await waitSelector('.game-result-summary');

      if (!capturedCC && studentChoice === 'cooperate' && partnerChoice === 'cooperate') {
        await shot('15-game-result-ambos-cooperan.png');
        capturedCC = true;
      } else if (!capturedCP && studentChoice === 'cooperate' && partnerChoice === 'protect') {
        await shot('16-game-result-cooperaste-protegio.png');
        capturedCP = true;
      } else if (!capturedPC && studentChoice === 'protect' && partnerChoice === 'cooperate') {
        await shot('17-game-result-protegiste-coopero.png');
        capturedPC = true;
      } else if (
        enc.block === 2 &&
        !capturedPPBlock2 &&
        studentChoice === 'protect' &&
        partnerChoice === 'protect'
      ) {
        await shot('22-game-result-ambos-protegieron.png');
        capturedPPBlock2 = true;
      }

      await wait(220);
      if (r < enc.roundsTotal) {
        await clickButtonByText('Siguiente ronda');
      } else {
        await clickButtonByText('Elegir estilo');
      }
    }

    // Fase guess
    await waitSelector('.game-guess-grid');
    await selectGuessOption(enc.style);
    if (!capturedGuess) {
      await shot('18-game-guess.png');
      capturedGuess = true;
    }

    await wait(220);
    if (encIdx < match1.encounters.length - 1) {
      await clickButtonByText('Siguiente compañero');
    } else {
      await clickButtonByText('Terminar partida');
    }
  }

  if (!capturedCC || !capturedCP || !capturedPC || !capturedPPBlock2) {
    throw new Error(
      `No se capturaron los 4 casos de resultado: CC=${capturedCC}, CP=${capturedCP}, PC=${capturedPC}, PP2=${capturedPPBlock2}`,
    );
  }

  // 23. POST
  await waitText('TERMINASTE LA PARTIDA');
  await js(`(() => {
    const groups = [...document.querySelectorAll('[role="radiogroup"]')];
    groups[0]?.querySelectorAll('button')[3]?.click();
    groups[1]?.querySelectorAll('button')[1]?.click();
  })()`);
  await wait(100);
  await shot('23-post.png');

  // 24. FEEDBACK resumen de una partida completa
  await clickButtonByText('Ver retroalimentación');
  await waitText('RESULTADOS');
  await waitText('Ver resultados completos');
  await shot('24-feedback-resumen.png');

  // 25. FEEDBACK vista completa de una partida completa
  await clickButtonByText('Ver resultados completos');
  await waitText('Puntaje individual');
  await shot('25-feedback-partida-completa.png');

  // Segunda partida: siempre Protegerme -> cooperación baja (0%) sin traiciones con respuesta
  await clickButtonByText('Jugar otra partida');
  await waitText('¿CÓMO TE SIENTES?');
  await js(`(() => {
    const groups = [...document.querySelectorAll('[role="radiogroup"]')];
    groups[0]?.querySelectorAll('button')[1]?.click();
    groups[1]?.querySelectorAll('button')[3]?.click();
  })()`);
  await wait(100);
  await clickButtonByText('Empezar a jugar');
  await waitText('COMPAÑERO 1 DE 6');

  for (let encIdx = 0; encIdx < 6; encIdx += 1) {
    const roundsTotal = encIdx < 3 ? 6 : 5;
    await wait(220);
    await clickButtonByText('Empezar a jugar');
    for (let r = 1; r <= roundsTotal; r += 1) {
      await waitSelector('button.game-choice-btn');
      await clickDecisionButton('protect');
      await waitSelector('.game-result-summary');
      await wait(220);
      if (r < roundsTotal) {
        await clickButtonByText('Siguiente ronda');
      } else {
        await clickButtonByText('Elegir estilo');
      }
    }
    await waitSelector('.game-guess-grid');
    await selectGuessOption('unsure');
    await wait(220);
    if (encIdx < 5) {
      await clickButtonByText('Siguiente compañero');
    } else {
      await clickButtonByText('Terminar partida');
    }
  }

  await waitText('TERMINASTE LA PARTIDA');
  await js(`(() => {
    const groups = [...document.querySelectorAll('[role="radiogroup"]')];
    groups[0]?.querySelectorAll('button')[1]?.click();
    groups[1]?.querySelectorAll('button')[3]?.click();
  })()`);
  await wait(100);
  await clickButtonByText('Ver retroalimentación');
  await waitText('RESULTADOS');

  // 26. FEEDBACK resumen cooperación baja sin traiciones con respuesta
  await shot('26-feedback-resumen-cooperacion-baja.png');

  // 27. RECORDS lista
  await clickSelector('button.btn-back');
  await waitText('Jugar');
  await clickButtonByText('Ver avance');
  await waitText('Historial de partidas');
  await shot('27-records-lista.png');

  // 28. RECORDS detalle
  await clickSelector('tr[aria-label^="Ver detalle de partida"]');
  await waitText('Detalle por compañero');
  await shot('28-records-detalle.png');

  console.log('Todas las capturas generadas correctamente en:', outDir);
  if (!win.isDestroyed()) {
    win.destroy();
  }
}

const mainTimer = setTimeout(() => {
  console.error(`Tiempo límite interno agotado (${MAIN_TIMEOUT_MS} ms).`);
  app.exit(1);
}, MAIN_TIMEOUT_MS);

run()
  .then(() => {
    clearTimeout(mainTimer);
    app.exit(0);
  })
  .catch((err) => {
    clearTimeout(mainTimer);
    console.error('Error en captura de pantallas:', err);
    app.exit(1);
  });
