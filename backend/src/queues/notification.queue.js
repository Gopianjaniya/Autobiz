class InMemoryQueue {
    constructor(name) {
        this.name = name;
        this.handlers = [];
    }

    process(handler) {
        this.handlers.push(handler);
    }

    async add(data) {
        const job = { id: `notif_${Date.now()}`, data };
        setImmediate(async() => {
            for (const handler of this.handlers) {
                await handler(job);
            }
        });
        return job;
    }
}

export const notificationQueue = new InMemoryQueue('notifications');