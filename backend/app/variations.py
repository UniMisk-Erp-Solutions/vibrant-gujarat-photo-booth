"""The 60 prompts: 20 animals, each for one person, two people and a family.

They are plain text files kept outside the code, in
wildlife-template-variations/<NN-animal>/<01-single-person|02-duo|03-family>/prompt.txt,
so the people running the booth can read and edit them. Visitors never send prompt
text: the browser names an animal and an experience, and the server picks the file.

Every file is checked when the server starts. A missing, empty or unsuitable one
stops the server with a list of the problems, and no other prompt is ever
substituted for it, because a wrong prompt would be paid for.
"""

from pathlib import Path

from .prompts import MAX_PEOPLE

# Template ID -> its folder. Kept in the order of src/data/templates.js.
ANIMAL_FOLDERS = {
    "asiaticLion": "01-asiatic-lion",
    "indianLeopard": "02-indian-leopard",
    "wildAss": "03-indian-wild-ass",
    "blackbuck": "04-blackbuck",
    "flamingo": "05-greater-flamingo",
    "crocodile": "06-marsh-crocodile",
    "desertFox": "07-indian-desert-fox",
    "bustard": "08-great-indian-bustard",
    "chinkara": "09-chinkara",
    "slothBear": "10-sloth-bear",
    "indianWolf": "11-indian-wolf",
    "stripedHyena": "12-striped-hyena",
    "nilgai": "13-nilgai",
    "fourHornedAntelope": "14-four-horned-antelope",
    "pangolin": "15-indian-pangolin",
    "jungleCat": "16-jungle-cat",
    "goldenJackal": "17-indian-golden-jackal",
    "skimmer": "18-indian-skimmer",
    "dalmatianPelican": "19-dalmatian-pelican",
    "sarusCrane": "20-sarus-crane",
}

# Experience -> (folder, fixed number of people or None, word its prompt must contain)
EXPERIENCES = {
    "single": ("01-single-person", 1, "ONE"),
    "duo": ("02-duo", 2, "TWO"),
    "family": ("03-family", None, "FAMILY"),
}

MIN_FAMILY = 2
MIN_LENGTH, MAX_LENGTH = 800, 6000


class VariationError(RuntimeError):
    """One or more prompt files are missing or unsuitable."""


def people_allowed(experience: str, people: int | None) -> int | None:
    """The number of people to use, or None if this combination is not allowed."""
    fixed = EXPERIENCES[experience][1]
    if fixed is not None:
        return fixed if people in (None, fixed) else None
    return people if people is not None and MIN_FAMILY <= people <= MAX_PEOPLE else None


def load(root: Path) -> dict[tuple[str, str], str]:
    prompts: dict[tuple[str, str], str] = {}
    problems: list[str] = []
    for template_id, animal in ANIMAL_FOLDERS.items():
        for experience, (folder, _, marker) in EXPERIENCES.items():
            path = root / animal / folder / "prompt.txt"
            label = f"{animal}/{folder}"
            try:
                text = path.read_text(encoding="utf-8").strip()
            except OSError:
                problems.append(f"{label}: prompt.txt is missing")
                continue
            except UnicodeDecodeError:
                problems.append(f"{label}: prompt.txt is not UTF-8 text")
                continue
            if not MIN_LENGTH <= len(text) <= MAX_LENGTH:
                problems.append(f"{label}: {len(text)} characters, expected {MIN_LENGTH} to {MAX_LENGTH}")
            elif "2:3" not in text:
                problems.append(f"{label}: does not ask for a 2:3 photograph")
            elif marker not in text:
                problems.append(f"{label}: does not say {marker}, so it is not the {experience} prompt")
            else:
                prompts[(template_id, experience)] = text
    if problems:
        raise VariationError(
            f"{len(problems)} of {len(ANIMAL_FOLDERS) * len(EXPERIENCES)} prompt files cannot be used "
            f"(folder: {root}):\n  " + "\n  ".join(problems)
        )
    return prompts
