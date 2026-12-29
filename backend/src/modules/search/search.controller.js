import { asyncHandler } from '../../utils/asyncHandler.js';
import { searchService } from './search.service.js';

export const searchController = {
    search: asyncHandler(async(req, res) => {
        const { q } = req.query;
        const results = await searchService.globalSearch(req.workspaceId, q);
        res.status(200).json({
            status: 'success',
            data: results
        });
    })
};

