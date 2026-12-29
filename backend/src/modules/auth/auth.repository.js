import { User } from '../users/user.model.js';
import { Session } from './session.model.js';

export const authRepository = {
    findUserByEmail: async(email) => {
        return await User.findOne({ email }).select('+password');
    },

    findUserById: async(id) => {
        return await User.findById(id);
    },

    createUser: async(userData) => {
        const user = await User.create(userData);
        return user.toObject();
    },

    createSession: async(sessionData) => {
        return await Session.create(sessionData);
    }
};
