/**
 * Seeds the DAO's values on Intuition testnet 13579: each value is pinned,
 * created as an atom, and claimed as (value, is value of, intuition.box) with a
 * FOR stake, from a few test wallets, which then back some of each other's.
 *
 *   bun packages/core/scripts/seed-values.ts            # says what it would do
 *   bun packages/core/scripts/seed-values.ts --send     # sends
 *
 * Needs the app running (APP_URL, default http://localhost:8080) to pin through
 * its /resources/pin-thing route, and the OWS test wallets. Those share one
 * mnemonic, so every signature is made at the account's own index, without
 * broadcasting, and sent only once the recovered signer is the expected
 * address (CLAUDE.md, "Test wallets (OWS)").
 */
import { execFileSync } from "node:child_process";
import {
  createPublicClient,
  encodeFunctionData,
  formatEther,
  http,
  parseAbi,
  parseEther,
  recoverTransactionAddress,
  serializeTransaction,
  stringToHex,
  type Address,
  type Hex,
  type TransactionSerializableEIP1559,
} from "viem";

import { DAO_CLAIMS, DAO_LABEL } from "../src/dao/claims";
import { findCanonicalAtomByLabel } from "../src/intuition/atoms";
import { INTUITION_NETWORKS } from "../src/intuition/network";

const NETWORK = INTUITION_NETWORKS.testnet;
const APP_URL = process.env.APP_URL ?? "http://localhost:8080";
const PREFIX = process.env.OWS_PREFIX ?? "trust-testing-account";
const SEND = process.argv.includes("--send");
const STAKE = parseEther("0.01");

/** The wallets that seed, by their number: the wallet's name ends with it, its index is one less. */
const ACCOUNTS = [3, 4, 5];

const VALUES: { name: string; description: string }[] = [
  {
    name: "Members decide",
    description:
      "What intuition.box stands for, who is in it and where its money goes are decided by its members, not by a core team.",
  },
  {
    name: "Decisions on the graph",
    description:
      "Every decision is a public claim anyone can read, back or oppose. Nothing that binds the DAO is decided in a private chat.",
  },
  {
    name: "Delegate, don't abstain",
    description:
      "If you can't follow a subject, lend your voice to someone who does. A voice that is lent still counts; a voice that is silent does not.",
  },
  {
    name: "Change your mind in public",
    description:
      "A stake can be withdrawn and a vote changed. We would rather see someone update their position than defend one they no longer hold.",
  },
  {
    name: "Progressive decentralization",
    description:
      "We hand over one decision at a time, once the tool for it works. We don't claim to be more decentralized than we are.",
  },
  {
    name: "Open books",
    description:
      "What the DAO holds, who signs for it and every payment that leaves are visible to anyone, at any time.",
  },
  {
    name: "Pay for outcomes",
    description:
      "Rewards go to work that shipped and can be checked, not to promises, titles or time spent.",
  },
  {
    name: "Reward what already helped",
    description:
      "Work that proved useful before anyone asked for it deserves a reward as much as work that was commissioned.",
  },
  {
    name: "Spend to grow the ecosystem",
    description:
      "The budget exists to bring more builders and more use to Intuition. A payment that does neither needs a good reason.",
  },
  {
    name: "Open source by default",
    description:
      "What the DAO pays for is public and reusable, unless there is a compelling reason otherwise, stated in the open.",
  },
  {
    name: "Ship small, ship often",
    description:
      "A working first version this week beats a complete one next quarter. We learn from what people use.",
  },
  {
    name: "Build on Intuition",
    description:
      "We use the protocol for our own governance, reputation and records, so we find its limits before others do.",
  },
  {
    name: "Dogfood before we recommend",
    description:
      "We don't ask the ecosystem to adopt a tool or a practice we have not run ourselves.",
  },
  {
    name: "Document as you go",
    description:
      "A decision, a design or a mission is not finished until someone who wasn't there can understand why it was made.",
  },
  {
    name: "Contribution over status",
    description:
      "Influence comes from what you did for the DAO and how others judge it, not from seniority, holdings or who you know.",
  },
  {
    name: "Open door",
    description:
      "Anyone can propose, submit and take part before being a member. Membership recognizes people who already contribute.",
  },
  {
    name: "Feedback is a gift",
    description:
      "We review each other's work plainly and kindly, and we treat a clear critique as help, not as an attack.",
  },
  {
    name: "Credit the source",
    description:
      "We name the people and projects whose work we build on, on-chain where we can.",
  },
  {
    name: "Humans and agents, accountable together",
    description:
      "Members may act through AI agents, inside limits they set and can revoke. The member stays answerable for what their agent does.",
  },
  {
    name: "Own your data and your voice",
    description:
      "Your identity, your reputation and your votes belong to you. You can take them elsewhere, and nobody can cast them without your consent.",
  },
];

const abi = parseAbi([
  "function getAtomCost() view returns (uint256)",
  "function getTripleCost() view returns (uint256)",
  "function getBondingCurveConfig() view returns ((address registry, uint256 defaultCurveId))",
  "function isTermCreated(bytes32 id) view returns (bool)",
  "function calculateAtomId(bytes data) pure returns (bytes32)",
  "function calculateTripleId(bytes32 subjectId, bytes32 predicateId, bytes32 objectId) pure returns (bytes32)",
  "function getShares(address account, bytes32 termId, uint256 curveId) view returns (uint256)",
  "function createAtoms(bytes[] atomDatas, uint256[] assets) payable returns (bytes32[])",
  "function createTriples(bytes32[] subjectIds, bytes32[] predicateIds, bytes32[] objectIds, uint256[] assets) payable returns (bytes32[])",
  "function depositBatch(address receiver, bytes32[] termIds, uint256[] curveIds, uint256[] assets, uint256[] minShares) payable returns (uint256[])",
]);

const client = createPublicClient({
  chain: NETWORK.chain,
  // RPC_URL picks another endpoint of the same network when the default one misbehaves
  transport: http(process.env.RPC_URL),
});
const read = <T>(functionName: string, args: unknown[] = []) =>
  client.readContract({
    address: NETWORK.multivault,
    abi,
    functionName,
    args,
  } as never) as Promise<T>;

/**
 * Signs a transaction at the account's own index. OWS returns the signature
 * alone (r, s, then a recovery byte), as JSON spread over several lines: the
 * signed transaction is put together here.
 */
function owsSign(account: number, tx: TransactionSerializableEIP1559): Hex {
  const unsigned = serializeTransaction(tx);
  const out = execFileSync(
    "ows",
    [
      "sign",
      "tx",
      "--wallet",
      `${PREFIX}${account}`,
      "--index",
      String(account - 1),
      "--chain",
      `eip155:${NETWORK.chain.id}`,
      "--tx",
      unsigned,
      "--json",
    ],
    { encoding: "utf8" },
  );
  const json = JSON.parse(
    out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1),
  ) as { signature?: string; recovery_id?: number };
  const signature = json.signature?.replace(/^0x/, "");
  if (!signature || signature.length < 128 || json.recovery_id === undefined)
    throw new Error("OWS returned no signature.");
  return serializeTransaction(tx, {
    r: `0x${signature.slice(0, 64)}`,
    s: `0x${signature.slice(64, 128)}`,
    yParity: json.recovery_id,
  });
}

/** Each account's address, read from a signature it made: never assumed from the wallet's name. */
const addresses = new Map<number, Address>();
async function addressOf(account: number): Promise<Address> {
  const known = addresses.get(account);
  if (known) return known;
  const probe: TransactionSerializableEIP1559 = {
    chainId: NETWORK.chain.id,
    type: "eip1559",
    to: NETWORK.multivault,
    nonce: 0,
    gas: 21_000n,
    maxFeePerGas: 1n,
    maxPriorityFeePerGas: 1n,
    value: 0n,
  };
  // signed, never sent: only its signer is read
  const address = await recoverTransactionAddress({
    serializedTransaction: owsSign(account, probe) as never,
  });
  addresses.set(account, address);
  return address;
}

/** Signs at the account's index, checks who signed, then sends and waits for the receipt. */
async function send(
  account: number,
  what: string,
  data: Hex,
  value: bigint,
): Promise<Hex | null> {
  const from = await addressOf(account);
  // a revert shows here, before anything is signed
  await client.call({ account: from, to: NETWORK.multivault, data, value });
  if (!SEND) {
    console.log(`  would send, account ${account}: ${what}`);
    return null;
  }
  const [nonce, fees, gas] = await Promise.all([
    // the mined count: this RPC's "pending" count runs ahead of what it then accepts
    client.getTransactionCount({ address: from, blockTag: "latest" }),
    client.estimateFeesPerGas(),
    client.estimateGas({
      account: from,
      to: NETWORK.multivault,
      data,
      value,
    }),
  ]);
  // The sequencer checks the nonce against its own state, which this RPC's
  // read nodes do not always match: when it answers "nonce too high … state: N",
  // the transaction is signed again with N, the nonce it expects.
  let next = nonce;
  let hash: Hex | undefined;
  for (let attempt = 0; hash === undefined; attempt++) {
    const unsigned: TransactionSerializableEIP1559 = {
      chainId: NETWORK.chain.id,
      type: "eip1559",
      to: NETWORK.multivault,
      data,
      value,
      nonce: next,
      gas: (gas * 13n) / 10n,
      maxFeePerGas: fees.maxFeePerGas,
      maxPriorityFeePerGas: fees.maxPriorityFeePerGas,
    };
    const signed = owsSign(account, unsigned);
    const signer = await recoverTransactionAddress({
      serializedTransaction: signed as never,
    });
    if (signer !== from)
      throw new Error(
        `Account ${account} signed as ${signer}, not ${from}: nothing was sent.`,
      );
    try {
      hash = await client.sendRawTransaction({ serializedTransaction: signed });
    } catch (error) {
      const expected = /nonce too high.*state: (\d+)/.exec(String(error));
      if (attempt >= 3 || !expected) throw error;
      next = Number(expected[1]);
    }
  }
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success")
    throw new Error(`${what} reverted: ${hash}`);
  console.log(`  sent, account ${account}: ${what} ${hash}`);
  return hash;
}

/** Pins a Thing through the app, as the propose form does. */
async function pin(
  thing: { name: string; description?: string },
  wallet: Address,
) {
  const res = await fetch(`${APP_URL}/resources/pin-thing`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: `bp-wallet=${wallet}`,
    },
    body: JSON.stringify({
      name: thing.name,
      description: thing.description ?? "",
      image: "",
      url: "",
    }),
  });
  const body = (await res.json().catch(() => null)) as {
    uri?: string;
    error?: string;
  } | null;
  if (!res.ok || !body?.uri)
    throw new Error(
      `Could not pin "${thing.name}": ${body?.error ?? res.status}`,
    );
  return body.uri;
}

/** Who backs a value besides its proposer: 2, 1 or 0 of the other accounts, spread over the list. */
const extraBackers = (index: number, proposer: number) => {
  const others = ACCOUNTS.filter((a) => a !== proposer);
  return others.slice(0, [2, 1, 0, 1][index % 4]);
};

const [atomCost, tripleCost, curve] = await Promise.all([
  read<bigint>("getAtomCost"),
  read<bigint>("getTripleCost"),
  read<{ defaultCurveId: bigint }>("getBondingCurveConfig"),
]);
const curveId = curve.defaultCurveId;

console.log(
  `${SEND ? "Seeding" : "Dry run:"} ${VALUES.length} values on ${NETWORK.chain.name} (${NETWORK.chain.id})`,
);
for (const account of ACCOUNTS) {
  const address = await addressOf(account);
  const balance = await client.getBalance({ address });
  console.log(
    `  account ${account}: ${address}, ${formatEther(balance)} ${NETWORK.currencySymbol}`,
  );
}
if (new Set(addresses.values()).size !== ACCOUNTS.length)
  throw new Error("Two accounts signed with the same address.");

// the claim's two fixed words: the predicate, and the DAO's atom the membership claims use
const first = await addressOf(ACCOUNTS[0]);
const dao = await findCanonicalAtomByLabel(DAO_LABEL);
if (!dao) throw new Error(`No atom labelled "${DAO_LABEL}" on this network.`);
const daoId = dao.term_id as Hex;
const predicateLabel = DAO_CLAIMS.value.predicates[0];
const existingPredicate = await findCanonicalAtomByLabel(predicateLabel);
let predicateId = existingPredicate?.term_id as Hex | undefined;
if (!predicateId) {
  const data = stringToHex(await pin({ name: predicateLabel }, first));
  predicateId = await read<Hex>("calculateAtomId", [data]);
  if (!(await read<boolean>("isTermCreated", [predicateId])))
    await send(
      ACCOUNTS[0],
      `create the predicate "${predicateLabel}"`,
      encodeFunctionData({
        abi,
        functionName: "createAtoms",
        args: [[data], [atomCost]],
      }),
      atomCost,
    );
}
console.log(`  DAO atom ${daoId}\n  predicate ${predicateId}`);

// each account proposes its values: one transaction for the atoms, one for the claims
const claims: { name: string; id: Hex; proposer: number }[] = [];
for (const [slot, account] of ACCOUNTS.entries()) {
  const mine = VALUES.map((value, index) => ({ value, index })).filter(
    ({ index }) => index % ACCOUNTS.length === slot,
  );
  const wallet = await addressOf(account);
  const atoms: { name: string; data: Hex; id: Hex }[] = [];
  for (const { value } of mine) {
    const data = stringToHex(await pin(value, wallet));
    atoms.push({
      name: value.name,
      data,
      id: await read<Hex>("calculateAtomId", [data]),
    });
  }
  const created = await Promise.all(
    atoms.map((atom) => read<boolean>("isTermCreated", [atom.id])),
  );
  const newAtoms = atoms.filter((_, i) => !created[i]);
  if (newAtoms.length > 0)
    await send(
      account,
      `create ${newAtoms.length} value atoms`,
      encodeFunctionData({
        abi,
        functionName: "createAtoms",
        args: [newAtoms.map((a) => a.data), newAtoms.map(() => atomCost)],
      }),
      atomCost * BigInt(newAtoms.length),
    );

  const triples = await Promise.all(
    atoms.map(async (atom) => ({
      ...atom,
      tripleId: await read<Hex>("calculateTripleId", [
        atom.id,
        predicateId,
        daoId,
      ]),
    })),
  );
  const claimed = await Promise.all(
    triples.map((t) => read<boolean>("isTermCreated", [t.tripleId])),
  );
  const newTriples = triples.filter((_, i) => !claimed[i]);
  // in a dry run the atoms do not exist yet, so the claims cannot be simulated
  if (newTriples.length > 0 && (SEND || newAtoms.length === 0))
    await send(
      account,
      `claim ${newTriples.length} values with ${formatEther(STAKE)} FOR each`,
      encodeFunctionData({
        abi,
        functionName: "createTriples",
        args: [
          newTriples.map((t) => t.id),
          newTriples.map(() => predicateId),
          newTriples.map(() => daoId),
          newTriples.map(() => tripleCost + STAKE),
        ],
      }),
      (tripleCost + STAKE) * BigInt(newTriples.length),
    );
  else if (newTriples.length > 0)
    console.log(
      `  would send, account ${account}: claim ${newTriples.length} values with ${formatEther(STAKE)} FOR each`,
    );
  for (const t of triples)
    claims.push({ name: t.name, id: t.tripleId, proposer: account });
}

// then each account backs some of the others' values, so the list has a ranking
for (const account of ACCOUNTS) {
  const wallet = await addressOf(account);
  const wanted = claims.filter((claim) =>
    extraBackers(
      VALUES.findIndex((v) => v.name === claim.name),
      claim.proposer,
    ).includes(account),
  );
  const held = SEND
    ? await Promise.all(
        wanted.map((claim) =>
          read<bigint>("getShares", [wallet, claim.id, curveId]),
        ),
      )
    : wanted.map(() => 0n);
  const toBack = wanted.filter((_, i) => held[i] === 0n);
  if (toBack.length === 0) continue;
  const what = `back ${toBack.length} values with ${formatEther(STAKE)} FOR each`;
  if (!SEND) {
    console.log(`  would send, account ${account}: ${what}`);
    continue;
  }
  await send(
    account,
    what,
    encodeFunctionData({
      abi,
      functionName: "depositBatch",
      args: [
        wallet,
        toBack.map((c) => c.id),
        toBack.map(() => curveId),
        toBack.map(() => STAKE),
        // testnet seed with no one else trading these vaults: no slippage bound
        toBack.map(() => 0n),
      ],
    }),
    STAKE * BigInt(toBack.length),
  );
}

console.log(
  `\n${SEND ? "Seeded" : "Would seed"}:\n${claims
    .map(
      (claim) =>
        `  ${claim.id} ${claim.name} (account ${claim.proposer}, +${
          extraBackers(
            VALUES.findIndex((v) => v.name === claim.name),
            claim.proposer,
          ).length
        } backers)`,
    )
    .join("\n")}`,
);
