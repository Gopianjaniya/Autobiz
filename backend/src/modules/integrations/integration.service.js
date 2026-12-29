import { Integration } from './integration.model.js';
import { credentialVault } from './credentialVault.js';
import { AppError } from '../../utils/AppError.js';

export const integrationService = {
    create: async(workspaceId, data) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }

        const encryptedCredentials = credentialVault.storeSecret(data.credentials || {});
        const record = {
            workspaceId,
            provider: data.provider,
            name: data.name,
            status: 'connected',
            encryptedCredentials,
            metadata: data.metadata || {}
        };

        return await Integration.create(record);
    },

    listByWorkspace: async(workspaceId) => {
        if (!workspaceId) {
            throw new AppError('Workspace context is required', 400);
        }
        return await Integration.find({ workspaceId }).select('-encryptedCredentials');
    }
};
