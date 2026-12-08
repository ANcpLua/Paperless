export type EventSourceFactory = (url: string) => EventSource;

export const defaultEventSourceFactory: EventSourceFactory = (url) => new EventSource(url);
