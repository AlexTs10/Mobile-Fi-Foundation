import { useQueryClient } from "@tanstack/react-query";
import { 
  useCreateLineItem as useGeneratedCreateLineItem, 
  useUpdateLineItem as useGeneratedUpdateLineItem,
  useImportLineItems as useGeneratedImportLineItems
} from "@workspace/api-client-react";

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export function useCreateLineItem() {
  const queryClient = useQueryClient();
  return useGeneratedCreateLineItem({
    request: { headers: getHeaders() },
    mutation: {
      onSuccess: (_, variables) => {
        queryClient.invalidateQueries({ queryKey: [`/api/jobs/${variables.id}`] });
      }
    }
  });
}

export function useUpdateLineItem() {
  const queryClient = useQueryClient();
  return useGeneratedUpdateLineItem({
    request: { headers: getHeaders() },
    mutation: {
      onSuccess: () => {
        // Invalidate all job details since we don't know which job the line item belongs to from the variables alone
        queryClient.invalidateQueries({ queryKey: [`/api/jobs`] });
      }
    }
  });
}

export function useImportLineItems() {
  const queryClient = useQueryClient();
  return useGeneratedImportLineItems({
    request: { headers: getHeaders() },
    mutation: {
      onSuccess: (_, variables) => {
        queryClient.invalidateQueries({ queryKey: [`/api/jobs/${variables.id}`] });
      }
    }
  });
}
