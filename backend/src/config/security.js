export const securityConfig = {
    bcryptRounds: 10,
    rateLimitWindowMs: 15 * 60 * 1000, // 15 mins
    rateLimitMax: 300,
    sessionTimeoutHours: 24,
    maxWorkflowExecutionTimeMs: 60000,
    maxPayloadSizeBytes: 10 * 1024 * 1024 // 10MB
};