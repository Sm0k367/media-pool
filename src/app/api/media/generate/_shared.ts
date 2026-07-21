/** Shared exports so route can import without circular issues */
export {
  buildFullPrompt,
  createLocalSwarm,
  MEDIA_KINDS,
} from "@/lib/media-generator";

export type GenerateInputShape = {
  prompt: string;
  kind: string;
};
