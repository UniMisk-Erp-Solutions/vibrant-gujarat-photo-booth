import InactivityTimer from './components/InactivityTimer.jsx';
import KioskLayout from './components/KioskLayout.jsx';
import TopBar from './components/TopBar.jsx';
import { useAppUpdate } from './hooks/useAppUpdate.js';
import { BoothStatusContext, useBoothStatus } from './hooks/useBoothStatus.js';
import { useTranslation } from './localization/LanguageContext.js';
import LanguageProvider from './localization/LanguageProvider.jsx';
import { DEFAULT_LANGUAGE } from './localization/languages.js';
import { SCREENS } from './navigation/screens.js';
import { useKioskNavigation } from './navigation/useKioskNavigation.js';
import CameraPage from './pages/CameraPage.jsx';
import ExperienceSelectionPage from './pages/ExperienceSelectionPage.jsx';
import DownloadPage from './pages/DownloadPage.jsx';
import PrintPage from './pages/PrintPage.jsx';
import ProcessingPage from './pages/ProcessingPage.jsx';
import ResultPage from './pages/ResultPage.jsx';
import TemplatePreviewPage from './pages/TemplatePreviewPage.jsx';
import TemplateSelectionPage from './pages/TemplateSelectionPage.jsx';
import WelcomePage from './pages/WelcomePage.jsx';

function renderScreen(navigation, finish) {
  const { screen, goTo, restart, template, templateIndex, selectTemplate } = navigation;
  const { photo, savePhoto, discardPhoto, result, saveResult, people, setPeople } = navigation;
  const { experience, chooseExperience } = navigation;

  // The photo goes straight from the camera to the AI: there is no review step.
  // Leaving the camera or the processing screen throws the photo away, so the next
  // visit to the camera always starts a fresh countdown.
  // Once a visit has its AI portrait, it is kept until Finish: one per visitor
  const hasPortrait = Boolean(result && !result.isPlaceholder);
  const openCamera = () => {
    if (hasPortrait) {
      goTo(SCREENS.result);
      return;
    }
    discardPhoto();
    goTo(SCREENS.camera);
  };
  const leaveCamera = () => {
    if (!hasPortrait) discardPhoto();
    goTo(SCREENS.preview);
  };

  switch (screen) {
    case SCREENS.experience:
      return (
        <KioskLayout header={<TopBar onBack={restart} />}>
          <ExperienceSelectionPage
            selected={experience}
            onSelect={chooseExperience}
            onContinue={() => goTo(SCREENS.templates)}
          />
        </KioskLayout>
      );
    case SCREENS.templates:
      return (
        <KioskLayout header={<TopBar onBack={() => goTo(SCREENS.experience)} />}>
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
          <TemplatePreviewPage
            template={template}
            experience={experience}
            people={people}
            onPeopleChange={setPeople}
            onUse={openCamera}
          />
        </KioskLayout>
      );
    case SCREENS.camera:
      return (
        <KioskLayout header={<TopBar onBack={leaveCamera} />}>
          <CameraPage
            template={template}
            onCapture={(captured) => {
              savePhoto(captured);
              goTo(SCREENS.processing);
            }}
          />
        </KioskLayout>
      );
    case SCREENS.processing:
      return (
        <KioskLayout header={<TopBar onBack={openCamera} />}>
          <ProcessingPage
            template={template}
            photo={photo}
            experience={experience}
            people={people}
            onBack={openCamera}
            onComplete={(next) => {
              saveResult(next);
              goTo(SCREENS.result);
            }}
          />
        </KioskLayout>
      );
    case SCREENS.result:
      return (
        // A real portrait is the visit's only one, so there is nothing to go back to.
        // A demo sample can be redone from the camera.
        <KioskLayout header={<TopBar onBack={hasPortrait ? undefined : openCamera} />}>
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
        <KioskLayout showLanguage>
          <WelcomePage onStart={() => goTo(SCREENS.experience)} />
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
  const booth = useBoothStatus(screen);

  return (
    <BoothStatusContext.Provider value={booth}>
      {renderScreen(navigation, finish)}
      <InactivityTimer
        // An untouched welcome screen has nothing to reset
        enabled={!idle}
        screen={screen}
        onTimeout={finish}
      />
    </BoothStatusContext.Provider>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <Kiosk />
    </LanguageProvider>
  );
}
