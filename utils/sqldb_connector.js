/// This module handles the connection and writing operations to the SQL database using mysql2/promise.
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

const mysql_connector = async ()=>{
    try {
        const connection = await mysql.createConnection({
          host: process.env.DB_HOST || 'localhost',
          port: process.env.DB_PORT || 3306,
          user: process.env.DB_USER,
          password: process.env.DB_PASSWORD,
          database: process.env.DB_NAME
        });
        return connection;
    } catch (err) {
        console.log('Database Connection Failed! Bad Config: ', err);
        throw err;
    }
}

const mysql_writer = async (query, params)=>{
    const connection = await mysql_connector();
    try {
        const [results] = await connection.execute(query, params);
        return results;
    } catch (err) {
        console.error('Database Query Failed: ', err);
        throw err;
    } finally {
        // Always close the connection to free up resources
        await connection.end();
    }
}

const mysql_reader = async (query, params = []) => {
    const connection = await mysql_connector();
    try {
        // Handle multiple queries
        if (Array.isArray(query)) {
            const results = [];
            for (let i = 0; i < query.length; i++) {
                const queryParams = Array.isArray(params[i]) ? params[i] : [];
                const [result] = await connection.execute(query[i], queryParams);
                results.push(result);
            }
            return results;
        }
        // Handle single query
        const [results] = await connection.execute(query, params);
        return results;
    } catch (err) {
        console.error('Database Query Failed: ', err);
        throw err;
    } finally {
        // Always close the connection to free up resources
        await connection.end();
    }
}

export { mysql_writer, mysql_reader };