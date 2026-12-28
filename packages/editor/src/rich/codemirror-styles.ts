import "../ok/ok-codemirror.css";
import "./codemirror-tokens.css";

// Give all OK code views a single stylesheet request, independent of their editor code.
export const codeMirrorStyles = "stylesheet" as const;
