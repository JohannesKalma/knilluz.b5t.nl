import fs from 'node:fs/promises';
import { readFile} from 'fs/promises';

const readFileAsync = async (filePath) => {
    try {
        const data = await readFile(filePath, 'utf8');
        const jsonData = JSON.parse(data);
        return jsonData;
    } catch (err) {
        console.error(`Error reading file ${filePath}:`, err);
        throw err;
    }
}

const jsonData = await readFileAsync('./post.json')

jsonData.forEach(item => {
    console.log(item.title);
});


//console.log(jsonData[0]);
