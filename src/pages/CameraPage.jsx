import LiveCamera from '../components/LiveCamera.jsx';
import { useTranslation } from '../localization/LanguageContext.js';

// The camera. Once the photo is taken the app moves straight on to the AI, and
// this screen closes, which switches the camera off.
export default function CameraPage({ template, onCapture }) {
  const { t } = useTranslation();

  return <LiveCamera templateName={t(`templates.${template.id}.name`)} onCapture={onCapture} />;
}
