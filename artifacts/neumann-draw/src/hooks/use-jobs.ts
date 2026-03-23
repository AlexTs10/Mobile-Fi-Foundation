import { useQueryClient } from "@tanstack/react-query";
import { useGetJobs as useGeneratedGetJobs, useCreateJob as useGeneratedCreateJob, useGetJobById as useGeneratedGetJobById } from "@workspace/api-client-react";

const getHeaders = () => {
  const token = localStorage.getItem("neumann_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export function useJobs() {
  return useGeneratedGetJobs({
    request: { headers: getHeaders() }
  });
}

export function useJob(id: number) {
  return useGeneratedGetJobById(id, {
    request: { headers: getHeaders() }
  });
}

export function useCreateJob() {
  const queryClient = useQueryClient();
  return useGeneratedCreateJob({
    request: { headers: getHeaders() },
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/jobs"] });
      }
    }
  });
}
