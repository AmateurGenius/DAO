/**
 * Sets up what `QuestVoteEnforcer`'s deployment reads from the graph, on one
 * network per run (ADR 0127): the `of` predicate and the DAO level's triple
 * `(DAO, of, intuition.box)` (ADR 0112), and the predicates the publisher
 * links accounts with.
 *
 *   cd packages/core && bun scripts/setup-enforcer-graph.ts --chain 13579|1155 [--rpc url] [--wallet name] [--send]
 *
 * Dry by default: it reads the chain and the network's indexer, prints what it
 * would create and the DAO level's term id, simulates what it can, and pins
 * and sends nothing. With `--send` it pins what is missing through the
 * network's GraphQL endpoint, then OWS signs each transaction without
 * broadcasting it; the script recovers the signer, compares it with the
 * wallet's address, and only then sends. The wallet defaults to
 * `trust-testing-account1` and signs at its own derivation index.
 */
import { execFileSync, execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createPublicClient,
  encodeFunctionData,
  formatEther,
  getAddress,
  http,
  isAddressEqual,
  parseAbi,
  recoverTransactionAddress,
  serializeTransaction,
  stringToHex,
  type Address,
  type Hex,
  type TransactionSerializableEIP1559,
  type TransactionSerializedEIP1559,
} from "viem";
import { z } from "zod";

import {
  ENFORCER_GRAPH_ATOMS,
  ENFORCER_GRAPH_PREDICATE_KEYS,
  ENFORCER_GRAPH_PREDICATES,
  pinThing,
  planEnforcerGraph,
  type EnforcerGraphChain,
  type EnforcerGraphManifest,
  type EnforcerGraphPredicate,
} from "../src/delegation/enforcer-graph";
import { findCanonicalAtomByLabel } from "../src/intuition/atoms";
import {
  INTUITION_NETWORKS,
  setNetworkResolver,
} from "../src/intuition/network";

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const SEND = args.includes("--send");
const WALLET = option("--wallet") ?? "trust-testing-account1";
const fail = (message: string): never => {
  console.error(`setup-enforcer-graph: ${message}`);
  process.exit(1);
};

const isGraphChain = (id: number): id is EnforcerGraphChain =>
  id in ENFORCER_GRAPH_ATOMS;
const requested = Number(
  option("--chain") ??
    fail(
      "usage: bun scripts/setup-enforcer-graph.ts --chain 13579|1155 [--rpc url] [--wallet name] [--send]",
    ),
);
const chainId = isGraphChain(requested)
  ? requested
  : fail(`no DAO atoms are named for chain ${requested}`);
const network =
  Object.values(INTUITION_NETWORKS).find((n) => n.chain.id === chainId) ??
  fail(`unknown chain ${chainId}`);
setNetworkResolver(() => network.key);
const MV = network.multivault;
const atoms = ENFORCER_GRAPH_ATOMS[chainId];
const symbol = network.currencySymbol;

const client = createPublicClient({
  chain: network.chain,
  transport: http(option("--rpc"), { timeout: 120_000 }),
});
const rpcChainId = await client.getChainId();
if (rpcChainId !== chainId)
  fail(`the RPC serves chain ${rpcChainId}, not ${chainId}`);

const abi = parseAbi([
  "function getAtomCost() view returns (uint256)",
  "function getTripleCost() view returns (uint256)",
  "function isAtom(bytes32 atomId) view returns (bool)",
  "function isTermCreated(bytes32 id) view returns (bool)",
  "function calculateAtomId(bytes data) pure returns (bytes32)",
  "function calculateTripleId(bytes32 subjectId, bytes32 predicateId, bytes32 objectId) pure returns (bytes32)",
  "function createAtoms(bytes[] atomDatas, uint256[] assets) payable returns (bytes32[])",
  "function createTriples(bytes32[] subjectIds, bytes32[] predicateIds, bytes32[] objectIds, uint256[] assets) payable returns (bytes32[])",
]);
const [atomCost, tripleCost] = await Promise.all([
  client.readContract({ address: MV, abi, functionName: "getAtomCost" }),
  client.readContract({ address: MV, abi, functionName: "getTripleCost" }),
]);
const isAtom = (id: Hex) =>
  client.readContract({ address: MV, abi, functionName: "isAtom", args: [id] });
const isCreated = (id: Hex) =>
  client.readContract({
    address: MV,
    abi,
    functionName: "isTermCreated",
    args: [id],
  });
const atomIdOf = (data: Hex) =>
  client.readContract({
    address: MV,
    abi,
    functionName: "calculateAtomId",
    args: [data],
  });
const daoTripleOf = async (of: Hex) => {
  const id = await client.readContract({
    address: MV,
    abi,
    functionName: "calculateTripleId",
    args: [atoms.dao, of, atoms.organization],
  });
  return { id, created: await isCreated(id) };
};
const createTriple = (of: Hex) =>
  encodeFunctionData({
    abi,
    functionName: "createTriples",
    args: [[atoms.dao], [of], [atoms.organization], [tripleCost]],
  });

// ------------------------------------------------------------------ wallet

const require = createRequire(import.meta.url);
const ows = require(
  `${execSync("npm root -g").toString().trim()}/@open-wallet-standard/core`,
) as {
  listWallets: () => Array<{
    name: string;
    accounts: Array<{
      chainId: string;
      address: string;
      derivationPath?: string;
    }>;
  }>;
};
const account =
  ows
    .listWallets()
    .find((w) => w.name === WALLET)
    ?.accounts.find((a) => a.chainId.startsWith("eip155:")) ??
  fail(`no OWS wallet ${WALLET} with an EVM account`);
const FROM: Address = getAddress(account.address);
// Wallets can share one mnemonic: sign at this wallet's own index, the last
// segment of its EVM derivation path (CLAUDE.md, test wallets).
const INDEX = Number(account.derivationPath?.split("/").pop() ?? Number.NaN);
if (!Number.isInteger(INDEX)) fail(`${WALLET} lists no EVM derivation path`);

// ------------------------------------------------------------------ read

/** The skill's predicate rule: the label's most used atom that is not a plain string. */
const predicateByLabel = async (
  key: EnforcerGraphPredicate,
): Promise<Hex | null> => {
  const found = await findCanonicalAtomByLabel(
    ENFORCER_GRAPH_PREDICATES[key].name,
  );
  // the indexer returns a term id as 32-byte hex
  return found ? (found.term_id as Hex) : null;
};
const predicates: Record<EnforcerGraphPredicate, Hex | null> = {
  of: await predicateByLabel("of"),
  hasVotingAccountId: await predicateByLabel("hasVotingAccountId"),
  hasDelegationManagerId: await predicateByLabel("hasDelegationManagerId"),
};
const named = {
  dao: await isAtom(atoms.dao),
  organization: await isAtom(atoms.organization),
};
const daoTriple = predicates.of ? await daoTripleOf(predicates.of) : null;

const termId = z.custom<Hex>(
  (value) => typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value),
  "a 32-byte term id",
);
const manifestPath = resolve(HERE, `../deployments/${chainId}.json`);
const manifest: EnforcerGraphManifest = existsSync(manifestPath)
  ? z
      .object({
        hasVotingAccountId: termId.optional(),
        hasDelegationManagerId: termId.optional(),
        daoId: termId.optional(),
      })
      .parse(JSON.parse(readFileSync(manifestPath, "utf8")))
  : {};

const plan = planEnforcerGraph(
  { chainId, named, predicates, daoTriple },
  manifest,
);

console.log(
  `${network.chain.name} (${chainId}), MultiVault ${MV}: an atom costs ${formatEther(atomCost)} ${symbol}, a triple ${formatEther(tripleCost)} ${symbol}`,
);
console.log(
  `  DAO                      ${atoms.dao} ${named.dao ? "" : "MISSING"}`,
);
console.log(
  `  intuition.box            ${atoms.organization} ${named.organization ? "" : "MISSING"}`,
);
for (const key of ENFORCER_GRAPH_PREDICATE_KEYS)
  console.log(
    `  ${ENFORCER_GRAPH_PREDICATES[key].name.padEnd(24)} ${predicates[key] ?? "to pin and create"}`,
  );
console.log(
  `  (DAO, of, intuition.box) ${daoTriple ? `${daoTriple.id}${daoTriple.created ? "" : " to create"}` : "to create, after `of`"}`,
);
if (plan.problems.length)
  fail(
    `the graph differs from what the deployment needs:\n  ${plan.problems.join("\n  ")}`,
  );
if (!plan.pin.length && !plan.createDaoTriple) {
  console.log(`Nothing to create.\nDAO_TERM_ID=${daoTriple?.id}`);
  process.exit(0);
}

// ------------------------------------------------------------------ dry run

const simulate = (data: Hex, value: bigint) =>
  client.call({ account: FROM, to: MV, data, value }).then(
    () => "simulation ok",
    (error: Error) => `simulation FAILS ${error.message.split("\n")[0]}`,
  );

if (!SEND) {
  if (plan.pin.length)
    console.log(
      `Would pin ${plan.pin.map((key) => `"${ENFORCER_GRAPH_PREDICATES[key].name}"`).join(", ")}, then create them in one createAtoms from ${FROM} (${formatEther(atomCost * BigInt(plan.pin.length))} ${symbol}).`,
    );
  if (plan.createDaoTriple)
    console.log(
      `Would create (DAO, of, intuition.box) from ${FROM} (${formatEther(tripleCost)} ${symbol}): ${
        predicates.of
          ? await simulate(createTriple(predicates.of), tripleCost)
          : "simulated once `of` exists"
      }.`,
    );
  console.log("Dry run: nothing pinned or sent. Add --send to create.");
  process.exit(0);
}

// ------------------------------------------------------------------ signing

const owsSignature = z.object({
  signature: z.string().regex(/^(0x)?[0-9a-fA-F]{128,130}$/),
  recovery_id: z.number().int().min(0).max(1),
});

/** OWS signs without broadcasting; the signed transaction is put together here. */
function owsSign(
  tx: TransactionSerializableEIP1559,
): TransactionSerializedEIP1559 {
  const out = execFileSync(
    "ows",
    [
      "sign",
      "tx",
      "--wallet",
      WALLET,
      "--index",
      String(INDEX),
      "--chain",
      `eip155:${chainId}`,
      "--tx",
      serializeTransaction(tx),
      "--json",
    ],
    { encoding: "utf8" },
  );
  const signed = owsSignature.safeParse(
    JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1)),
  );
  if (!signed.success) return fail("OWS returned no signature");
  const signature = signed.data.signature.replace(/^0x/, "");
  return serializeTransaction(tx, {
    r: `0x${signature.slice(0, 64)}`,
    s: `0x${signature.slice(64, 128)}`,
    yParity: signed.data.recovery_id,
  });
}

// A probe signature, never sent: OWS must sign as the wallet's address.
const probe = await recoverTransactionAddress({
  serializedTransaction: owsSign({
    chainId,
    type: "eip1559",
    to: MV,
    nonce: 0,
    gas: 21_000n,
    maxFeePerGas: 1n,
    maxPriorityFeePerGas: 1n,
    value: 0n,
  }),
});
if (!isAddressEqual(probe, FROM))
  fail(`${WALLET} signs as ${probe} at index ${INDEX}, not ${FROM}`);

async function send(what: string, data: Hex, value: bigint) {
  const simulation = await simulate(data, value);
  if (simulation !== "simulation ok") fail(`${what}: ${simulation}`);
  const [nonce, gas, fees] = await Promise.all([
    client.getTransactionCount({ address: FROM, blockTag: "pending" }),
    client.estimateGas({ account: FROM, to: MV, data, value }),
    client.estimateFeesPerGas(),
  ]);
  const signed = owsSign({
    chainId,
    type: "eip1559",
    to: MV,
    data,
    value,
    nonce,
    gas: (gas * 12n) / 10n,
    maxFeePerGas: fees.maxFeePerGas,
    maxPriorityFeePerGas: fees.maxPriorityFeePerGas,
  });
  const signer = await recoverTransactionAddress({
    serializedTransaction: signed,
  });
  if (!isAddressEqual(signer, FROM))
    fail(`${what} is signed by ${signer}, not ${FROM}`);
  const hash = await client.sendRawTransaction({
    serializedTransaction: signed,
  });
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") fail(`${what} reverted: ${hash}`);
  console.log(`  ${what}: ${hash}, block ${receipt.blockNumber}`);
}

// ------------------------------------------------------------------ send

console.log(`Sending from ${WALLET} (${FROM}, index ${INDEX}).`);
const ids = new Map<EnforcerGraphPredicate, Hex>();
const toCreate: Array<{ key: EnforcerGraphPredicate; id: Hex; data: Hex }> = [];
for (const key of plan.pin) {
  const thing = ENFORCER_GRAPH_PREDICATES[key];
  const uri = await pinThing(thing, network.graphqlUrl);
  const data = stringToHex(uri);
  const id = await atomIdOf(data);
  ids.set(key, id);
  const exists = await isCreated(id);
  console.log(
    `  pinned "${thing.name}": ${uri}, atom ${id}${exists ? ", already created" : ""}`,
  );
  if (!exists) toCreate.push({ key, id, data });
}
if (toCreate.length) {
  await send(
    `createAtoms ${toCreate.map(({ key }) => `"${ENFORCER_GRAPH_PREDICATES[key].name}"`).join(", ")}`,
    encodeFunctionData({
      abi,
      functionName: "createAtoms",
      args: [toCreate.map(({ data }) => data), toCreate.map(() => atomCost)],
    }),
    atomCost * BigInt(toCreate.length),
  );
  for (const { key, id } of toCreate)
    if (!(await isCreated(id)))
      fail(
        `"${ENFORCER_GRAPH_PREDICATES[key].name}" is not created after createAtoms`,
      );
}

const of =
  predicates.of ?? ids.get("of") ?? fail("no `of` atom to link the DAO with");
const triple = await daoTripleOf(of);
if (!triple.created) {
  await send(
    "createTriples (DAO, of, intuition.box)",
    createTriple(of),
    tripleCost,
  );
  if (!(await isCreated(triple.id)))
    fail("the DAO triple is not created after createTriples");
}
for (const key of ENFORCER_GRAPH_PREDICATE_KEYS)
  console.log(
    `${ENFORCER_GRAPH_PREDICATES[key].name}: ${predicates[key] ?? ids.get(key)}`,
  );
console.log(`DAO_TERM_ID=${triple.id}`);
