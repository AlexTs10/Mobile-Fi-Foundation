import { useGetContractors as useGeneratedGetContractors } from "@workspace/api-client-react";

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export function useContractors() {
  return useGeneratedGetContractors({
    request: { headers: getHeaders() }
  });
}
