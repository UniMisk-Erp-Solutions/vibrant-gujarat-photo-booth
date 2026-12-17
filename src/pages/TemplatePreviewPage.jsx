import { ArrowRight } from "lucide-react";
import Button from "../components/Button.jsx";
import PrivacyNotice from "../components/PrivacyNotice.jsx";
import { EVENT_CONFIG } from "../data/eventConfig.js";
import { FAMILY_MIN } from "../data/experiences.js";
import Viewfinder from "../components/Viewfinder.jsx";
import { useBooth } from "../hooks/useBoothStatus.js";
import { useTranslation } from "../localization/LanguageContext.js";
import "./TemplatePreviewPage.css";

// Only a family is asked; Single and Duo already know their number
const CHOICES = Array.from(
  { length: EVENT_CONFIG.maxPeople - FAMILY_MIN + 1 },
  (_, index) => FAMILY_MIN + index,
);

export default function TemplatePreviewPage({
  template,
  experience,
  people,
  onPeopleChange,
  onUse,
}) {
  const { t } = useTranslation();
  const demo = useBooth() === "demo";
  const { id, image, focus, credit } = template;

  return (
    <section className="screen preview">
      <figure className="preview__stage">
        <img
          src={image}
          style={{ objectPosition: focus }}
          alt={t(`templates.${id}.name`)}
        />
        <Viewfinder />
        <p className="preview__badge">{t("preview.badge")}</p>
        <figcaption>
          {credit
            ? `${t("common.photo")}: ${credit.author} · ${credit.license}`
            : t("common.artwork")}
        </figcaption>
      </figure>

      <div className="preview__details">
        <h1>{t(`templates.${id}.name`)}</h1>
        <p className="preview__location">{t(`templates.${id}.location`)}</p>
        <p className="preview__description">
          {t(`templates.${id}.description`)}
        </p>
        <p className="preview__note">{t("preview.note")}</p>
        <PrivacyNotice>
          {t(demo ? "privacy.demo" : "privacy.preview")}
        </PrivacyNotice>
      </div>

      {experience === "family" && (
        <label className="preview__people">
          <span>{t("preview.people")}</span>
          <select
            value={people ?? ""}
            onChange={(event) => onPeopleChange(Number(event.target.value))}
          >
            <option value="" disabled>
              {t("preview.choosePeople")}
            </option>
            {CHOICES.map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
        </label>
      )}

      <Button wide trailingIcon={ArrowRight} onClick={onUse} disabled={!people}>
        {t("preview.use")}
      </Button>
    </section>
  );
}
