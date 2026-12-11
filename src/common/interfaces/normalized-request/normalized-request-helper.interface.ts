import type { INormalizedRequest } from './normalized-request.interface.js';

export interface INormalizedRequestHelper {
  execute(request: string[]): INormalizedRequest;
}
