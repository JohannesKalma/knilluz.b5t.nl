import fs from 'node:fs/promises';
import path from 'path';
import { readFile, writeFile, mkdir } from 'fs/promises';

const readOutputJson = async () => {
    try {
        const data = await fs.readFile('./wp-export/output.json', 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error('Error reading output.json:', err);
    }
}

try {
    //1. Load Data
    const jsonData = await readOutputJson();
    const items = jsonData?.channel?.item || [];

    //2. Group by post type
    const grouped = items.reduce((acc, item) => {
        const postType = item['wp:post_type'] || 'unknown';
        acc[postType] ??= []; // Modern Nullish Coalescing Assignment
        acc[postType].push(item);
        return acc;
    }, {});

    //3. Save each group to a separate JSON file 
    const savePromises = Object.entries(grouped).map(([type, data]) => {
        const filePath = path.join('.', `${type}.json`);
        return writeFile(filePath, JSON.stringify(data, null, 2));
    });

    await Promise.all(savePromises);
    console.log(`Successfully split data into ${savePromises.length} files.`);

} catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
}
