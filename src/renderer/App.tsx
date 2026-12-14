import infinityLogo from './assets/logo/infinity.svg';

export function App(): JSX.Element {
  return (
    <main className="app-shell">
      <div className="trustloop-logo" aria-label="TrustLoop">
        <span>TrustL</span>
        <img
          src={infinityLogo}
          alt=""
          aria-hidden="true"
          className="trustloop-logo-infinity"
        />
        <span>p</span>
      </div>
    </main>
  );
}
