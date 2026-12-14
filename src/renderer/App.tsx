import React, { useEffect } from 'react';
import { soundEngine } from './audio';
import { useAppState, type UseAppStateOptions } from './hooks/useAppState';
import {
  FeedbackScreen,
  GameScreen,
  GuideScreen,
  MenuScreen,
  PostScreen,
  PreScreen,
  RecordsScreen,
  SettingsScreen,
  SplashScreen,
  UserSelectScreen,
} from './screens';

export interface AppProps {
  stateOptions?: UseAppStateOptions;
}

export function App({ stateOptions }: AppProps = {}): React.ReactElement {
  const state = useAppState(stateOptions);

  useEffect(() => {
    soundEngine.setConfig({
      enabled: state.settings.audioEnabled,
      volume: state.settings.audioVolume,
    });
  }, [state.settings.audioEnabled, state.settings.audioVolume]);

  const renderScreen = (): React.ReactElement => {
    switch (state.screen) {
      case 'SPLASH':
        return <SplashScreen />;
      case 'USER_SELECT':
        return (
          <UserSelectScreen
            users={state.usersData.users}
            activeUserId={state.activeUser?.id ?? state.usersData.activeUserId}
            errorMessage={state.errorMessage}
            onSelectProfile={state.selectProfile}
            onCreateOrEnterProfile={state.createOrEnterProfile}
            onDeleteProfile={state.deleteProfile}
          />
        );
      case 'MENU':
        return (
          <MenuScreen
            activeUser={state.activeUser}
            resumeState={state.resumeState}
            onChangeUser={() => state.navigateTo('USER_SELECT')}
            onContinue={state.continueFromMenu}
            onStartNew={state.startFromMenu}
            onDiscardAndStart={state.discardMatchAndStart}
            onNavigate={state.navigateTo}
          />
        );
      case 'GUIDE':
        return (
          <GuideScreen
            onBack={state.backFromGuide}
            onFinish={state.finishGuide}
          />
        );
      case 'SETTINGS':
        return (
          <SettingsScreen
            settings={state.settings}
            onUpdateSettings={state.updateSettings}
            onOpenGuide={() => state.openGuide('SETTINGS')}
            onBack={() => state.navigateTo('MENU')}
          />
        );
      case 'RECORDS':
        return (
          <RecordsScreen
            matches={state.matches}
            onBack={() => state.navigateTo('MENU')}
            onOpenFeedback={state.openFeedback}
          />
        );
      case 'PRE':
        return (
          <PreScreen
            onBack={() => state.navigateTo('MENU')}
            onSubmit={state.submitPre}
          />
        );
      case 'GAME':
        return (
          <GameScreen
            match={state.currentMatch}
            reduceMotion={state.settings.reduceMotion}
            onExitToMenu={() => state.navigateTo('MENU')}
            onSaveCheckpoint={state.saveGameCheckpoint}
            onFinishEncounters={() => state.navigateTo('POST')}
          />
        );
      case 'POST':
        return <PostScreen onSubmit={state.submitPost} />;
      case 'FEEDBACK':
        if (!state.feedbackMatch) {
          return (
            <MenuScreen
              activeUser={state.activeUser}
              resumeState={state.resumeState}
              onChangeUser={() => state.navigateTo('USER_SELECT')}
              onContinue={state.continueFromMenu}
              onStartNew={state.startFromMenu}
              onDiscardAndStart={state.discardMatchAndStart}
              onNavigate={state.navigateTo}
            />
          );
        }
        return (
          <FeedbackScreen
            match={state.feedbackMatch}
            onBackToMenu={() => state.navigateTo('MENU')}
            onPlayAgain={state.startFromMenu}
          />
        );
      default:
        return <SplashScreen />;
    }
  };

  return (
    <div className="app-viewport">
      <div className="app-canvas">{renderScreen()}</div>
    </div>
  );
}
