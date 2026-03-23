import { useCreateInvite as useGeneratedCreateInvite, useGetInviteByToken as useGeneratedGetInviteByToken } from "@workspace/api-client-react";

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export function useCreateInvite() {
  return useGeneratedCreateInvite({
    request: { headers: getHeaders() }
  });
}

export function useInviteContext(token: string) {
  return useGeneratedGetInviteByToken(token, {
    query: {
      enabled: !!token,
      retry: false
    }
  });
}
