import {
  networkFromCookies,
  setNetworkResolver,
  type NetworkKey,
} from "@intuition-box/core/intuition/network";
import { AsyncLocalStorage } from "node:async_hooks";

/**
 * The network of the request being handled. The root route's middleware
 * sets it from the visitor's cookie, so every loader, action and the server
 * render talk to the network the page will (spec/plan/network-switch.md).
 */
const requestNetwork = new AsyncLocalStorage<NetworkKey>();

setNetworkResolver(() => requestNetwork.getStore());

/** Runs `handle` on the network the request's cookies name. */
export function withRequestNetwork<T>(request: Request, handle: () => T): T {
  return requestNetwork.run(
    networkFromCookies(request.headers.get("Cookie")),
    handle,
  );
}
