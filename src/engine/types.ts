export interface Raster {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
}

/** A picture that steps can show: one of the clip's own frames, or a repaired copy of one. */
export interface Cel {
  raster: Raster;
  /** Index of the original frame it comes from. */
  origin: number;
  edited: boolean;
}

/** One entry of the result: a cel and how long it stays. The same cel may appear many times. */
export interface Step {
  id: number;
  cel: number;
  ms: number;
}

export interface Clip {
  name: string;
  width: number;
  height: number;
  loop: boolean;
  /** Playing time of each original frame, in milliseconds. */
  durations: number[];
  /** The original frames first, repaired copies after them. */
  cels: Cel[];
  /** What the program that wrote the project noted about the clip; kept as it is, so it can recognise the result. */
  source?: object;
}
