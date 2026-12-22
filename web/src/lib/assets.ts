export type ArtPair = { light: string; dark: string };

const theme = (name: string): ArtPair => ({
  light: `/images/theme/${name}-light.webp`,
  dark: `/images/theme/${name}-dark.webp`,
});

export const ART = {
  intro: theme("intro"),
  statistics: theme("statistics"),
  awards: theme("awards"),
  countries: theme("countries"),
  monthly: theme("monthly"),
  viral: theme("viral-moment"),
  ratio: theme("ratio"),
  transition: theme("transition"),
  closing: theme("closing"),
  // Supporting portrait used only for the portrait country file panel.
  countryPortrait: "/images/twitter-wrapped/09-world-frame-portrait.webp",
} as const;
