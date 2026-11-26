function numberFromEnv(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) ? value : fallback;
}

export const RRF_K = Math.max(1, numberFromEnv("RRF_K", 60));
export const CANDIDATES_PER_QUERY = Math.max(1, numberFromEnv("CANDIDATES_PER_QUERY", 10));
export const MMR_LAMBDA = Math.min(1, Math.max(0, numberFromEnv("MMR_LAMBDA", 0.7)));
export const MMR_FINAL_K = Math.min(8, Math.max(5, numberFromEnv("MMR_FINAL_K", 6)));
