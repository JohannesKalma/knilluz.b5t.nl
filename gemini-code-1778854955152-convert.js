import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import TurndownService from 'turndown';

// Re-creating __dirname for ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const turndownService = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced'
});

async function convertPosts() {
  try {
    // 1. Read the JSON file
    const data = await fs.readFile('./export.json', 'utf-8');
    const posts = JSON.parse(data);

    const outputDir = path.join(__dirname, 'markdown_posts');

    // 2. Ensure output directory exists
    if (!existsSync(outputDir)) {
      await fs.mkdir(outputDir);
    }

    // 3. Map through posts
    const conversionPromises = posts.map(async (post, index) => {
      const htmlContent = post.content || '';
      const title = post.title || `post-${index}`;
      const slug = post.slug || title.toLowerCase().replace(/[^a-z0-9]/gi, '-');

      const markdown = turndownService.turndown(htmlContent);

      // Constructing Frontmatter
      const fileContent = `---
title: "${title.replace(/"/g, '\\"')}"
slug: "${slug}"
date: ${post.date || new Date().toISOString()}
---

${markdown}`;

      const fileName = `${slug}.md`;
      const filePath = path.join(outputDir, fileName);

      await fs.writeFile(filePath, fileContent);
      return fileName;
    });

    const results = await Promise.all(conversionPromises);
    console.log(`Successfully converted ${results.length} posts!`);

  } catch (error) {
    console.error('Error during conversion:', error);
  }
}

convertPosts();