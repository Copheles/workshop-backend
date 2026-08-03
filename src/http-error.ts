export class HttpError<TDetails = unknown> extends Error {
  public readonly name: string;

  constructor(
    public readonly status: number,
    message: string,
    opts?: {
      name?: string;
      details?: TDetails;
    },
  ) {
    super(message);
    this.name = opts?.name ?? "HttpError";
    this.details = opts?.details;
  }

  public readonly details?: TDetails;
}
