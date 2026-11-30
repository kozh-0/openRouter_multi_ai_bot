interface GenerationUsage {
  cost?: number | null;
}

export interface VideoJob {
  id?: string;
  status?: "completed" | "failed" | string;
  error?: unknown;
  unsigned_urls?: string[];
  usage?: GenerationUsage;
}

export interface ImageGenerationResponse {
  data?: { url?: string }[];
  usage?: GenerationUsage;
}

export interface ImageGenerationSettings {
  aspectRatio?: "1:1" | "3:2" | "2:3" | "4:3" | "3:4" | "16:9" | "9:16";
  resolution?: "1K" | "2K" | "4K";
  outputFormat?: "png" | "jpeg" | "webp";
}

export interface VideoGenerationSettings {
  model: string;
  filePrefix: string;
  logPrefix: string;
}

export interface VideoGenerationOptions extends VideoGenerationSettings {
  duration?: number;
  aspectRatio?: "1:1" | "4:3" | "3:4" | "16:9" | "9:16" | "21:9";
  resolution?: "480p" | "720p" | "1080p";
  generateAudio?: boolean;
  seed?: number;
  lastFrame?: string;
}
