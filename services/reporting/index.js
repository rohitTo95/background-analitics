import { mysql_reader } from "../../utils/sqldb_connector.js";

const createReport = async (data) => {
    const { site_id, date } = data;

    if (!site_id) {
        throw new Error('site_id is required');
    }

    // Build queries
    const dateCondition = date ? 'AND DATE(timestamp) = ?' : '';
    
    // Query for total views
    const total_view_query = `
        SELECT COUNT(*) AS total_views 
        FROM events 
        WHERE site_id = ? 
        AND event_type = 'page_view' 
        ${dateCondition}
    `;

    // Query for unique users
    const unique_user_query = `
        SELECT COUNT(DISTINCT user_id) AS unique_users 
        FROM events 
        WHERE site_id = ? 
        AND event_type = 'page_view' 
        ${dateCondition}
    `;

    // Query for top paths (top 3)
    const top_paths_query = `
        SELECT COALESCE(path, '/') AS path, COUNT(*) AS views 
        FROM events 
        WHERE site_id = ? 
        AND event_type = 'page_view' 
        ${dateCondition}
        GROUP BY path 
        ORDER BY views DESC 
        LIMIT 3
    `;

    try {
        const params = date ? [site_id, date] : [site_id];

        const [totalViewsResult] = await mysql_reader(total_view_query, params);
        const [uniqueUsersResult] = await mysql_reader(unique_user_query, params);
        const topPathsResult = await mysql_reader(top_paths_query, params);

        const report = {
            site_id: site_id,
            date: date || null,
            total_views: totalViewsResult?.total_views || 0,
            unique_users: uniqueUsersResult?.unique_users || 0,
            top_paths: topPathsResult || []
        };

        return report;
    } catch (err) {
        console.error('Error creating report:', err);
        throw err;
    }
};

export default createReport;