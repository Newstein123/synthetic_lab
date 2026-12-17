// Shared by the server report page and the client charts (must not live in a "use client" module).
// Reference data-viz palette: single series = slot 1 blue; sentiment = diverging
// warm/cool poles with a neutral gray midpoint.
export const SERIES_1 = "#2a78d6";
export const SENTIMENT_COLORS = {
  negative: "#e34948",
  mixed: "#eda100",
  neutral: "#b8b7b0",
  positive: "#2a78d6",
} as const;
