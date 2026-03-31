export interface PaletteColor {
  code: string;
  hex: string;
  rgb: [number, number, number];
  name?: string;
  count?: number;
}

export interface PixelChange {
  x: number;
  y: number;
  oldColorIndex: number;
  newColorIndex: number;
}

export interface HistoryEntry {
  type: "paint" | "fill" | "batch";
  changes: PixelChange[];
  timestamp: number;
}

export interface ArtworkMetadata {
  sourceImageUrl?: string;
  generatedAt?: string;
  style: string;
  resolution: number;
  previewUrl?: string;
  previewStorageKey?: string;
  taskId?: string;
}

export interface PixelArtwork {
  id: string;
  title?: string;
  width: number;
  height: number;
  palette: PaletteColor[];
  pixels: number[][];
  history: HistoryEntry[];
  metadata: ArtworkMetadata;
  isPublic?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GenerateParams {
  resolution: number;
  paletteSize: number;
  style: "cute" | "cool" | "realistic" | "chibi";
  structureStrength: number;
}

export type GenerateStatus = "queued" | "processing" | "done" | "failed";

export type GenerateStep =
  | "analyzing"
  | "generating"
  | "pixelizing"
  | "encoding"
  | "complete";

export interface TaskProgressPayload {
  step?: GenerateStep;
  progress?: number;
  artworkId?: string;
  previewUrl?: string;
  error?: string;
}

export interface ProgressMessage {
  event: "progress" | "complete" | "error";
  data: TaskProgressPayload;
}

export interface ApiErrorResponse {
  error: string;
  message: string;
}

export interface UploadImageResponse {
  key: string;
  url: string;
  signedUrl: string;
  contentType: string;
  size: number;
}

export interface CreateGenerateTaskRequest {
  imageUrl: string;
  params: GenerateParams;
}

export interface CreateGenerateTaskResponse {
  taskId: string;
  status: GenerateStatus;
  estimatedWaitSeconds: number;
}

export interface GetGenerateTaskResponse extends GenerateTaskRecord {}

export interface GenerateTaskRecord {
  id: string;
  userId: string | null;
  sessionId: string | null;
  inputImage: string;
  params: GenerateParams;
  status: GenerateStatus;
  progress: number;
  errorMessage: string | null;
  artworkId: string | null;
  previewUrl?: string | null;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface SaveArtworkRequest {
  taskId?: string;
  title?: string;
  width: number;
  height: number;
  palette: PaletteColor[];
  pixels: number[][];
  sourceImageUrl?: string;
  isPublic?: boolean;
  metadata?: Partial<ArtworkMetadata>;
}

export interface UpdateArtworkRequest {
  title?: string;
  palette: PaletteColor[];
  pixels: number[][];
}

export interface ArtworkListQuery {
  page?: number;
  limit?: number;
  sort?: "newest" | "oldest";
}

export interface GalleryQuery {
  page?: number;
  limit?: number;
  sort?: "newest" | "popular";
}

export interface VisibilityRequest {
  isPublic: boolean;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  nickname: string | null;
  avatarUrl: string | null;
}

export interface AuthResponse {
  token: string;
  user: AuthenticatedUser;
}

export interface RegisterRequest {
  email: string;
  password: string;
  nickname?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface ArtworkRecord {
  id: string;
  userId: string | null;
  sessionId: string | null;
  title: string | null;
  width: number;
  height: number;
  palette: PaletteColor[];
  pixels: number[][];
  previewUrl: string | null;
  sourceImage: string | null;
  isPublic: boolean;
  viewCount: number;
  likeCount: number;
  likedByCurrentUser?: boolean;
  metadata: ArtworkMetadata;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
