class InMemoryQueue {
    constructor(name) {
        this.name = name;
        this.handlers = [];
    }

    process(handler) {
        this.handlers.push(handler);
    }

    async add(data) {
        const job = { id: `ai_${Date.now()}`, data };
        setImmediate(async() => {
            for (const handler of this.handlers) {
                await handler(job);
            }
        });
        return job;
    }
}

export const aiQueue = new InMemoryQueue('ai_tasks');