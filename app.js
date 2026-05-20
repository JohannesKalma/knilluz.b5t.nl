import fs from 'node:fs/promises';
import { readFile } from 'fs/promises';
import express from 'express';
import morgan from 'morgan';
import createError from 'http-errors';
import path from 'path';
import { fileURLToPath } from 'url';

const app = express();
const PORT = 3334;

// Recreating __dirname for ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Set EJS as the templating engine and explicitly point to the views directory
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

// MIDDLEWARE: HTTP Request Logger
app.use(morgan('dev'));

const dataFilePath = './wp-export/output.json';

const readFileAsync = async () => {
    try {
        const data = await readFile(dataFilePath, 'utf8');
        const jsonData = JSON.parse(data);
        return jsonData;
    } catch (err) {
        console.error(`Error reading file ${dataFilePath}:`, err);
        throw err;
    }
}

const frontpageData = async () => {
    try {
        // 1. Load Data with error handling
        const jsonData = await readFileAsync();

        // Safety check if JSON parsing failed or returned nothing
        if (!jsonData?.channel) {
            throw new Error("Invalid or empty data structure received.");
        }

        // 2. Safely extract items upfront
        const items = jsonData.channel.item || [];

        // 3. Filter and Map in a single pipeline (Replaces the heavy .reduce())
        const postsArray = items
            .filter(item => item['wp:post_type'] === 'post')
            .map(post => ({
                title: post.title,
                post_date: post['wp:post_date'],
                author: post['dc:creator'],
                post_id: post['wp:post_id'],
                post_name: post['wp:post_name'],
            }))
            // Fallback to 0 ensures NaN never breaks your sort
            .sort((a, b) => (Number(b.post_id) || 0) - (Number(a.post_id) || 0));

        // 4. Construct and return final data object
        return {
            title: jsonData.channel.title || 'No title found',
            description: jsonData.channel.description || 'No description found',
            item: postsArray
        };

    } catch (error) {
        console.error("Failed to process frontpage items:", error);
        // Return a safe fallback structure so the calling code doesn't crash
        return { title: 'Error', description: 'Failed to load', item: [] };
    }
};

app.get('/', async (req, res) => {
    //console.log("Received request for front page");
    const posts = await frontpageData();
    res.render('index', { posts });
});

function wpAutop(text) {
    if (!text) return '';

    // 1. Clean up the trailing non-breaking space WordPress loves to leave behind
    let cleaned = text.replace(/&nbsp;\s*$/, '').trim();

    // 2. Temporarily protect block elements like <pre>...</pre> so regex doesn't touch them
    const blocks = [];
    cleaned = cleaned.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (match) => {
        blocks.push(match);
        return `___BLOCK_PLACEHOLDER_${blocks.length - 1}___`;
    });

    // 3. Split the remaining text into paragraphs using double newlines
    const paragraphs = cleaned.split(/\n{2,}/);

    // 4. Process each paragraph chunk
    let htmlParagraphs = paragraphs.map(para => {
        para = para.trim();
        if (!para) return '';

        // If it's just our placeholder block, return it raw without <p> tags
        if (para.startsWith('___BLOCK_PLACEHOLDER_')) {
            return para;
        }

        // Replace any remaining single newlines inside normal text with <br />
        para = para.replace(/\n/g, '<br />\n');

        return `<p>${para}</p>`;
    });

    // 5. Join paragraphs back together
    let finalHTML = htmlParagraphs.filter(Boolean).join('\n');

    // 6. Restore the original <pre> blocks back into their placeholders
    blocks.forEach((block, index) => {
        finalHTML = finalHTML.replace(`___BLOCK_PLACEHOLDER_${index}___`, block);
    });

    return finalHTML;
}


const wpFixedContent = (content) => {
    //if (typeof content !== 'string') return content; // Guard clause for non-string content

    // 1. Replace WordPress-specific shortcodes with placeholders
    let fixedContent = content.replace(/\[gallery.*?\]/g, '[Gallery Placeholder]');

    // 2. Convert WordPress line breaks to HTML line breaks
    //fixedContent = fixedContent.replace(/\r\n|\r|\n/g, '<br>');

    // 3. Handle any other common WordPress formatting quirks here...
    fixedContent = wpAutop(fixedContent); // Example: Convert double line breaks to paragraphs

    return fixedContent;
}

const singlePostData = async (postId) => {
    try {
        const jsonData = await readFileAsync();
        const items = jsonData.channel.item || [];
        const post = items.find(item => item['wp:post_id'] === postId);

        if (!post) {
            throw createError(404, `Post with ID ${postId} not found.`);
        }

        return {
            title: post.title,
            content: wpFixedContent(post['content:encoded']) || 'No content available',
            author: post['dc:creator'],
            post_date: post['wp:post_date']
        };
    } catch (error) {
        console.error("Failed to process post data:", error);
        throw error;
    }
};

app.get('/:post_id', async (req, res, next) => {
    try {
        const post = await singlePostData(parseInt(req.params.post_id));
        res.render('post', { post });
    } catch (error) {
        next(error); // Pass the error to the global error handler
    }
});


// -----------------------------------------
// ERROR HANDLING MIDDLEWARE
// -----------------------------------------

// Catch 404
app.use((req, res, next) => {
    next(createError(404, `The pathway '${req.originalUrl}' was not found.`));
});

// Global Error Handler
app.use((err, req, res, next) => {
    console.error(`[ERROR] Status: ${err.status || 500} - ${err.message}`);

    const statusCode = err.status || 500;
    res.status(statusCode);

    if (statusCode === 404) {
        res.render('404', { url: req.originalUrl, message: err.message });
    } else {
        res.render('500', {
            message: err.message || "An internal server error occurred.",
            error: app.get('env') === 'development' ? err : {}
        });
    }
});

// Add a global helper function for all EJS templates
app.locals.formatPostDate = (dateString) => {
    // 1. Guard clause: Check if dateString is missing or not a string
    if (!dateString || typeof dateString !== 'string') {
        return 'Unknown Date';
    }

    // 2. Regex to validate the exact format: YYYY-MM-DD HH:mm:ss
    // Matches: 4 digits, dash, 2 digits, dash, 2 digits, space, 2 digits, colon, 2 digits, colon, 2 digits
    const dateRegex = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

    if (!dateRegex.test(dateString)) {
        return 'Invalid Date Format';
    }

    const dateObj = new Date(dateString.replace(' ', 'T'));

    const formatter = new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    });

    const parts = formatter.formatToParts(dateObj);
    const hash = Object.fromEntries(parts.map(p => [p.type, p.value]));

    return `${hash.day} ${hash.month} ${hash.year} at ${hash.hour}:${hash.minute}`;
};

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});