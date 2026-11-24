export type ComparisonSide = "a" | "b";
export interface ComparisonParseError { side: ComparisonSide; message: string; line?: number; column?: number; }
