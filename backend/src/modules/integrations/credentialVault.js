import { encrypt, decrypt } from '../../security/encryption.js';

export const credentialVault = {
    storeSecret: (secretObject) => {
        return encrypt(JSON.stringify(secretObject));
    },
    retrieveSecret: (encryptedSecret) => {
        if (!encryptedSecret) return null;
        const decrypted = decrypt(encryptedSecret);
        try {
            return JSON.parse(decrypted);
        } catch {
            return decrypted;
        }
    }
};