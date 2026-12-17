import LiveCamera from '../components/LiveCamera.jsx';
import PhotoReview from '../components/PhotoReview.jsx';
import { useTranslation } from '../localization/LanguageContext.js';

// Shows the camera until there is a photo, then the photo. The camera component
// is unmounted after capture, which switches the camera off.
export default function CameraPage({ template, photo, onCapture, onRetake, onContinue }) {
  const { t } = useTranslation();
  const templateName = t(`templates.${template.id}.name`);

  return photo ? (
    <PhotoReview
      photo={photo}
      templateName={templateName}
      onRetake={onRetake}
      onContinue={onContinue}
    />
  ) : (
    <LiveCamera templateName={templateName} onCapture={onCapture} />
  );
}
