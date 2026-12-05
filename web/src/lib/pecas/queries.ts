import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  encaminharPedidoPeca,
  listarPedidosPecas,
  receberPedidoPeca,
} from "./api";
import type { StatusPedido } from "./types";

/** Query keys and options for the parts requests (pedidos de peças). */

export const pedidoKeys = {
  all: ["pedidos-pecas"] as const,
  listas: () => [...pedidoKeys.all, "lista"] as const,
  lista: (status: StatusPedido | null) =>
    [...pedidoKeys.listas(), status ?? "todos"] as const,
};

export const listaPedidos = (status: StatusPedido | null) =>
  queryOptions({
    queryKey: pedidoKeys.lista(status),
    queryFn: ({ signal }) => listarPedidosPecas(status, signal),
  });

export function useEncaminharPedido() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, observacao }: { id: string; observacao: string }) =>
      encaminharPedidoPeca(id, observacao),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: pedidoKeys.listas() }),
  });
}

export function useReceberPedido() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => receberPedidoPeca(id),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: pedidoKeys.listas() }),
  });
}
