import InactivityTimer from './components/InactivityTimer.jsx';
import KioskLayout from './components/KioskLayout.jsx';
import TopBar from './components/TopBar.jsx';
import { useAppUpdate } from './hooks/useAppUpdate.js';
import { useTranslation } from './localization/LanguageContext.js';
import LanguageProvider from './localization/LanguageProvider.jsx';
import { DEFAULT_LANGUAGE } from './localization/languages.js';
import { SCREENS } from './navigation/screens.js';
import { useKioskNavigation } from './navigation/useKioskNavigation.js';
import CameraPage from './pages/CameraPage.jsx';
import DownloadPage from './pages/DownloadPage.jsx';
import PrintPage from './pages/PrintPage.jsx';
import ProcessingPage from './pages/ProcessingPage.jsx';
import ResultPage from './pages/ResultPage.jsx';
import TemplatePreviewPage from './pages/TemplatePreviewPage.jsx';
import TemplateSelectionPage from './pages/TemplateSelectionPage.jsx';
import WelcomePage from './pages/WelcomePage.jsx';

function renderScreen(navigation, finish) {
  const { screen, goTo, restart, template, templateIndex, selectTemplate } = navigation;
  const { photo, savePhoto, discardPhoto, result, saveResult } = navigation;

  // Leaving the camera for the preview throws the photo away, so the next visit
  // to the camera always starts a fresh countdown.
  const openCamera = () => {
    discardPhoto();
    goTo(SCREENS.camera);
  };
  const leaveCamera = () => {
    discardPhoto();
    goTo(SCREENS.preview);
  };

  switch (screen) {
    case SCREENS.templates:
      return (
        <KioskLayout header={<TopBar onBack={restart} />}>
          <TemplateSelectionPage
            selectedIndex={templateIndex}
            onSelect={selectTemplate}
            onContinue={() => goTo(SCREENS.preview)}
          />
        </KioskLayout>
      );
    case SCREENS.preview:
      return (
        <KioskLayout header={<TopBar onBack={() => goTo(SCREENS.templates)} />}>
          <TemplatePreviewPage template={template} onUse={openCamera} />
        </KioskLayout>
      );
    case SCREENS.camera:
      return (
        <KioskLayout header={<TopBar onBack={leaveCamera} />}>
          <CameraPage
            template={template}
            photo={photo}
            onCapture={savePhoto}
            // A photo that already has a result is not processed again
            onContinue={() => goTo(result ? SCREENS.result : SCREENS.processing)}
          />
        </KioskLayout>
      );
    case SCREENS.processing:
      return (
        <KioskLayout header={<TopBar onBack={() => goTo(SCREENS.camera)} />}>
          <ProcessingPage
            template={template}
            photo={photo}
            onBack={() => goTo(SCREENS.camera)}
            onComplete={(next) => {
              saveResult(next);
              goTo(SCREENS.result);
            }}
          />
        </KioskLayout>
      );
    case SCREENS.result:
      return (
        <KioskLayout header={<TopBar onBack={() => goTo(SCREENS.camera)} />}>
          <ResultPage
            result={result}
            onDownload={() => goTo(SCREENS.download)}
            onPrint={() => goTo(SCREENS.print)}
            onFinish={finish}
          />
        </KioskLayout>
      );
    // These two have their own large Back button at the foot of the screen
    case SCREENS.download:
      return (
        <KioskLayout>
          <DownloadPage result={result} onBack={() => goTo(SCREENS.result)} />
        </KioskLayout>
      );
    case SCREENS.print:
      return (
        <KioskLayout>
          <PrintPage result={result} onBack={() => goTo(SCREENS.result)} />
        </KioskLayout>
      );
    default:
      return (
        <KioskLayout>
          <WelcomePage onStart={() => goTo(SCREENS.templates)} />
        </KioskLayout>
      );
  }
}

function Kiosk() {
  const navigation = useKioskNavigation();
  const { screen, restart } = navigation;
  const { language, setLanguage } = useTranslation();

  // Ends the visit, whether the visitor pressed Finish or walked away
  const finish = () => {
    restart();
    setLanguage(DEFAULT_LANGUAGE);
  };

  // A new version reloads the page, so it waits for an untouched welcome screen
  const idle = screen === SCREENS.welcome && language === DEFAULT_LANGUAGE;
  useAppUpdate(idle);

  return (
    <>
      {renderScreen(navigation, finish)}
      <InactivityTimer
        // An untouched welcome screen has nothing to reset
        enabled={!idle}
        screen={screen}
        onTimeout={finish}
      />
    </>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <Kiosk />
    </LanguageProvider>
  );
}
