import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { createConfig, http } from 'wagmi';
import { injected } from 'wagmi/connectors';
import { defineChain } from 'viem';
import { CHAINS } from '@bidv/shared';

const hardhatInfo = CHAINS['hardhat-local'];
const evmInfo = CHAINS.evm;

const hardhatLocal = defineChain({
  id: hardhatInfo.chainId!,
  name: hardhatInfo.label,
  nativeCurrency: hardhatInfo.nativeCurrency!,
  rpcUrls: {
    default: { http: [process.env.NEXT_PUBLIC_RPC_HARDHAT || hardhatInfo.defaultRpcUrl!] },
  },
  testnet: true,
});

const evmTestnet = defineChain({
  id: evmInfo.chainId!,
  name: evmInfo.label,
  nativeCurrency: evmInfo.nativeCurrency!,
  rpcUrls: {
    default: { http: [process.env.NEXT_PUBLIC_RPC_EVM || evmInfo.defaultRpcUrl!] },
  },
  testnet: true,
});

const chains = [hardhatLocal, evmTestnet] as const;
const appName = 'BIDV RWA Điện gió';

const walletConnectProjectId = process.env.NEXT_PUBLIC_WC_PROJECT_ID;

export const wagmiConfig = walletConnectProjectId
  ? getDefaultConfig({ appName, projectId: walletConnectProjectId, chains, ssr: true })
  : createConfig({
      chains,
      connectors: [injected()],
      transports: {
        [hardhatLocal.id]: http(),
        [evmTestnet.id]: http(),
      },
      ssr: true,
    });
