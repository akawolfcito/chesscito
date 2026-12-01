// This file replaces wagmi only in the packaged Learn runtime. It provides
// disconnected read state for shared components that also serve MiniPay.
const disabled = () => { throw new Error("Wallet operations are unavailable on Android."); };
const disabledAsync = async () => disabled();
const noop = () => undefined;
const disconnected = Object.freeze({
  address: undefined,
  chain: undefined,
  chainId: undefined,
  connector: undefined,
  isConnected: false,
  isConnecting: false,
  isDisconnected: true,
  isReconnecting: false,
  status: "disconnected",
});
const noQuery = Object.freeze({
  data: undefined,
  error: null,
  isError: false,
  isFetched: false,
  isFetching: false,
  isLoading: false,
  isPending: false,
  isSuccess: false,
  refetch: async () => ({ data: undefined }),
  status: "pending",
});
const noMutation = Object.freeze({
  data: undefined,
  error: null,
  isPending: false,
  isSuccess: false,
  reset: noop,
});

export const celo = Object.freeze({ id: 42220 });
export const celoSepolia = Object.freeze({ id: 11142220 });
export const createConfig = () => undefined;
export const fallback = () => undefined;
export const http = () => undefined;
export const injected = () => undefined;
export const readContract = disabledAsync;
export const useAccount = () => disconnected;
export const useChainId = () => 0;
export const usePublicClient = () => undefined;
export const useConnect = () => noConnection;
export const useDisconnect = () => noDisconnection;
export const useReadContract = () => noQuery;
export const useReadContracts = () => noQuery;
export const useWaitForTransactionReceipt = () => noQuery;
export const useSignMessage = () => noSigning;
export const useSignTypedData = () => noTypedSigning;
export const useSwitchChain = () => noSwitching;
export const useWriteContract = () => noWriting;

const noConnection = Object.freeze({ ...noMutation, connectors: [], connect: disabled, connectAsync: disabledAsync });
const noDisconnection = Object.freeze({ ...noMutation, disconnect: noop, disconnectAsync: async () => undefined });
const noSigning = Object.freeze({ ...noMutation, signMessage: disabled, signMessageAsync: disabledAsync });
const noTypedSigning = Object.freeze({ ...noMutation, signTypedData: disabled, signTypedDataAsync: disabledAsync });
const noSwitching = Object.freeze({ ...noMutation, switchChain: disabled, switchChainAsync: disabledAsync });
const noWriting = Object.freeze({ ...noMutation, writeContract: disabled, writeContractAsync: disabledAsync });
