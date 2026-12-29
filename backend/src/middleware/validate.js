import { AppError } from '../utils/AppError.js';

export const validate = (schema) => (req, res, next) => {
    try {
        if (schema.body && req.body) {
            req.body = schema.body.parse(req.body);
        }
        if (schema.query && req.query) {
            req.query = schema.query.parse(req.query);
        }
        if (schema.params && req.params) {
            req.params = schema.params.parse(req.params);
        }
        next();
    } catch (err) {
        const details = err.errors ? err.errors.map(e => ({ field: e.path.join('.'), message: e.message })) : err.message;
        next(new AppError('Validation Error', 400, details));
    }
};