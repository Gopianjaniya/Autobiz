export const evaluateCondition = (conditionConfig, context) => {
    const { field, operator, value } = conditionConfig || {};
    const contextValue = field ? field.split('.').reduce((acc, part) => acc && acc[part], context) : undefined;

    switch (operator) {
        case 'equals':
            return contextValue === value;
        case 'not_equals':
            return contextValue !== value;
        case 'contains':
            return typeof contextValue === 'string' && contextValue.includes(value);
        case 'greater_than':
            return Number(contextValue) > Number(value);
        case 'less_than':
            return Number(contextValue) < Number(value);
        case 'exists':
            return contextValue !== undefined && contextValue !== null;
        default:
            return Boolean(contextValue);
    }
};