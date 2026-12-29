import bcrypt from 'bcryptjs';
import { securityConfig } from '../config/security.js';

export const hashPassword = async(plainPassword) => {
    return await bcrypt.hash(plainPassword, securityConfig.bcryptRounds);
};

export const comparePassword = async(plainPassword, hashedPassword) => {
    return await bcrypt.compare(plainPassword, hashedPassword);
};