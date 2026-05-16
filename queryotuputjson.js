import fs from 'node:fs/promises';
import path from 'path';
import { readFile, writeFile, mkdir } from 'fs/promises';

const qry = async () => {
    try {
        const data = await fs.readFile('./wp-export/output.json', 'utf8');
        const jsonData = JSON.parse(data);
        return jsonData;
    } catch (err) {
        console.error('Error reading output.json:', err);
    }
}   


const jsonData = await qry();

const grouped = jsonData?.channel?.item.reduce((acc, item) => {
    const postType = item['wp:post_type'] || 'unknown';
    if (!acc[postType]) {
        acc[postType] = [];
    }
    acc[postType].push(item);
    return acc;
}, {});

const savePromises = Object.entries(grouped).map(([type, data]) => {
      const filePath = path.join('.', `${type}.json`);
      return writeFile(filePath, JSON.stringify(data, null, 2));
    });

await Promise.all(savePromises);    