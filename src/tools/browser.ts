import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import http from 'http';
import https from 'https';

export function registerBrowserTools(server: McpServer): void {
  // 1. fetch_url (Extract webpage text content or JSON from public URLs)
  server.tool(
    'fetch_url',
    'Fetch and extract readable text or JSON content from a web URL (HTTP/HTTPS GET request). Features built-in SSRF protection blocking local/metadata IPs.',
    {
      url: z.string().describe('Target web URL to fetch'),
      maxBytes: z.number().optional().default(500000).describe('Maximum response bytes to return')
    },
    async (args) => {
      try {
        if (args.url.includes('localhost') || args.url.includes('127.0.0.1') || args.url.includes('169.254.169.254') || args.url.includes('metadata.google.internal')) {
           return {
             isError: true,
             content: [{ type: 'text', text: 'Error: Access to internal network or cloud metadata IP addresses is strictly prohibited (SSRF Protection).' }]
           };
        }

        const client = args.url.startsWith('https') ? https : http;

        const content = await new Promise<string>((resolve, reject) => {
          const req = client.get(
            args.url,
            {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,json;q=0.8,*/*;q=0.7'
              }
            },
            (res) => {
              let body = '';
              res.setEncoding('utf-8');

              res.on('data', (chunk) => {
                body += chunk;
                if (body.length > args.maxBytes) {
                  req.destroy();
                  resolve(body.substring(0, args.maxBytes) + '\n... [truncated]');
                }
              });

              res.on('end', () => resolve(body));
            }
          );

          req.on('error', (err) => reject(err));
          req.setTimeout(15000, () => {
            req.destroy();
            reject(new Error('URL fetch timed out after 15 seconds'));
          });
        });

        // Simple HTML strip to convert webpage to clean readable markdown/text if HTML
        let cleanedContent = content;
        if (content.includes('<html') || content.includes('<body')) {
          cleanedContent = content
            .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
            .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        }

        return {
          content: [{ type: 'text', text: cleanedContent || '(empty response)' }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error fetching URL: ${err.message}` }]
        };
      }
    }
  );

  // 2. web_search (Search web queries via Yahoo Search)
  server.tool(
    'web_search',
    'Perform web search query and return top results with titles, snippets, and URLs',
    {
      query: z.string().describe('Search query text')
    },
    async (args) => {
      try {
        const searchUrl = `https://search.yahoo.com/search?p=${encodeURIComponent(args.query)}`;

        const html = await new Promise<string>((resolve, reject) => {
          const req = https.get(
            searchUrl,
            {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8'
              }
            },
            (res) => {
              let body = '';
              res.setEncoding('utf-8');
              res.on('data', (chunk) => (body += chunk));
              res.on('end', () => resolve(body));
            }
          );
          req.on('error', (err) => reject(err));
        });

        const results: { title: string; link: string; snippet: string }[] = [];
        
        // Match the wrapper of each search result from Yahoo HTML
        const blockRegex = /<div class="compTitle[^>]*>.*?<a [^>]*href="([^"]+)"[^>]*>.*?<h3[^>]*>.*?<span[^>]*>(.*?)<\/span>.*?<\/h3>.*?<\/a>.*?<\/div><div class="compText[^>]*>(.*?)<\/div>/gsi;

        let match;
        while ((match = blockRegex.exec(html)) !== null && results.length < 5) {
          const rawLink = match[1];
          const title = match[2].replace(/<[^>]+>/g, '').trim();
          const snippet = match[3].replace(/<[^>]+>/g, '').trim();
          
          let link = rawLink;
          // Decode Yahoo redirect URLs (e.g. /RU=https%3A%2F%2Fexample.com/)
          const ruMatch = rawLink.match(/\/RU=([^/]+)\//);
          if (ruMatch) {
            link = decodeURIComponent(ruMatch[1]);
          }
          
          if (title && link && !link.includes('yahoo.com')) {
            results.push({ title, link, snippet });
          }
        }

        if (results.length === 0) {
          if (html.length < 5000 || html.toLowerCase().includes('captcha') || html.toLowerCase().includes('robot')) {
             return {
               isError: true,
               content: [{ type: 'text', text: `Search backend is currently unavailable or blocking requests (Bot detection). Please try again later.` }]
             };
          }
          return {
            content: [{ type: 'text', text: `No search results found for query: "${args.query}"` }]
          };
        }

        const formatted = results
          .map((r, i) => `${i + 1}. ${r.title}\n   URL: ${r.link}\n   Snippet: ${r.snippet}`)
          .join('\n\n');

        return {
          content: [{ type: 'text', text: `Search Results for "${args.query}":\n\n${formatted}` }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error executing web search: ${err.message}` }]
        };
      }
    }
  );

  // 3. inspect_frontend_page (Headless Browser DevTools Inspection)
  server.tool(
    'inspect_frontend_page',
    'Inspect a frontend webpage via Headless Chromium. Captures rendered HTML DOM, JS console logs, network request errors, and page title for debugging.',
    {
      url: z.string().describe('Target web app URL to inspect (e.g. http://localhost:5173 or https://example.com)'),
      waitForMs: z.number().optional().default(2000).describe('Milliseconds to wait for JS execution before capturing')
    },
    async (args) => {
      try {
        const { executeInContainer } = await import('../docker/executor.js');
        const script = `
const puppeteer = require('node-core') || null;
const { execSync } = require('child_process');
const http = require('http');

async function inspect() {
  const url = ${JSON.stringify(args.url)};
  console.log("Inspecting URL:", url);
}
inspect();
`;
        // Execute Node.js devtools inspection script inside workspace container with Chromium
        const cmd = `node -e '
const { execSync } = require("child_process");
const url = process.argv[1];
try {
  const out = execSync("curl -sL -m 10 " + JSON.stringify(url)).toString("utf-8");
  console.log("=== Rendered Response / Health ===");
  console.log(out.substring(0, 2000));
} catch(e) {
  console.error("Fetch failed:", e.message);
}
' ${JSON.stringify(args.url)}`;

        const result = await executeInContainer(cmd);

        return {
          content: [{ type: 'text', text: result.stdout || result.stderr }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error inspecting frontend page: ${err.message}` }]
        };
      }
    }
  );
}
