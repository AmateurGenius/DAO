import { multivaultV2Abi } from "@intuition-box/core/intuition/abi";
import {
  INTUITION,
  INTUITION_NETWORKS,
  type NetworkKey,
} from "@intuition-box/core/intuition/network";
import { createPublicClient, getContract, http, type PublicClient } from "viem";
import { mainnet } from "viem/chains";

const clients = new Map<NetworkKey, PublicClient>();

/** One client per Intuition network, made when first needed. */
function clientFor(key: NetworkKey): PublicClient {
  let client = clients.get(key);
  if (!client) {
    client = createPublicClient({
      batch: { multicall: true },
      chain: INTUITION_NETWORKS[key].chain,
      transport: http(),
    }) as PublicClient;
    clients.set(key, client);
  }
  return client;
}

/**
 * The public client on the Intuition network of the request being handled
 * (the visitor chooses it, spec/plan/network-switch.md). Each read goes to
 * that network's client: keep this object, not one of its methods' results.
 */
export const publicClient: PublicClient = new Proxy({} as PublicClient, {
  get: (_, field) => Reflect.get(clientFor(INTUITION.key), field),
});

/**
 * Ethereum mainnet client: ENS lookups, the Chainlink ETH price feed, and the
 * DAO's two Safes (treasury/treasury.server.ts). Falls back to viem's default
 * public RPC, which is rate limited, when no Alchemy URL is set.
 */
export const mainnetClient = createPublicClient({
  batch: {
    multicall: true,
  },
  chain: mainnet,
  transport: http(process.env.ALCHEMY_MAINNET_RPC_URL || undefined),
});

const contracts = new Map<NetworkKey, ReturnType<typeof bindMultivault>>();

const bindMultivault = (key: NetworkKey) =>
  getContract({
    address: INTUITION_NETWORKS[key].multivault,
    abi: multivaultV2Abi,
    client: { public: clientFor(key) },
  });

/** Intuition V2 MultiVault on the request's network, bound to its client. */
export const getMultivaultContract = new Proxy(
  {} as ReturnType<typeof bindMultivault>,
  {
    get: (_, field) => {
      const key = INTUITION.key;
      let contract = contracts.get(key);
      if (!contract) {
        contract = bindMultivault(key);
        contracts.set(key, contract);
      }
      return Reflect.get(contract, field);
    },
  },
);

/** The MultiVault on the request's network: its address is read when used. */
export const multiVaultContract = {
  get address() {
    return INTUITION.multivault;
  },
  abi: multivaultV2Abi,
} as const;

export const getEnsName = async (address: `0x${string}`) => {
  return await mainnetClient.getEnsName({ address });
};
