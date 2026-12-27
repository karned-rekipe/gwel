import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

export default defineConfig(({ mode, command, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const devServer = command === 'serve' && !isPreview
  const keycloakTokenProxyCaFile = devServer && env.KEYCLOAK_TOKEN_PROXY_CA_FILE?.trim()
  const keycloakTokenProxyCa = keycloakTokenProxyCaFile
    ? readFileSync(keycloakTokenProxyCaFile, 'utf8')
    : undefined

  return {
    plugins: [vue(), vueDevTools()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      proxy: {
        '/api/keycloak-token': {
          target: env.VITE_KEYCLOAK_TOKEN_PROXY_TARGET || 'http://127.0.0.1:5990',
          changeOrigin: true,
          ca: keycloakTokenProxyCa,
          bypass: (req) => {
            if (!devServer || req.method !== 'POST' || req.url !== '/api/keycloak-token') return false
          },
          rewrite: () => (
            `/realms/${encodeURIComponent(env.VITE_KEYCLOAK_REALM || 'rekipe')}`
            + '/protocol/openid-connect/token'
          ),
        },
        '/api/recipe-mcp': {
          target: env.VITE_RECIPE_MCP_PROXY_TARGET || 'http://127.0.0.1:8001',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/recipe-mcp/, ''),
        },
        '/api/meal-planner-mcp': {
          target: env.VITE_MEAL_PLANNER_MCP_PROXY_TARGET || 'http://127.0.0.1:8011',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/meal-planner-mcp/, ''),
        },
        '/api/shopping-mcp': {
          target: env.VITE_SHOPPING_MCP_PROXY_TARGET || 'http://127.0.0.1:8021',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/shopping-mcp/, ''),
        },
        '/api/recipe-agent-mcp': {
          target: env.VITE_RECIPE_AGENT_MCP_PROXY_TARGET || 'http://127.0.0.1:8004',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/recipe-agent-mcp/, ''),
        },
        '/api/ingredient-enrichment-mcp': {
          target: env.VITE_INGREDIENT_ENRICHMENT_MCP_PROXY_TARGET || 'http://127.0.0.1:8034',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/ingredient-enrichment-mcp/, ''),
        },
        '/api/meal-planner-agent-mcp': {
          target: env.VITE_MEAL_PLANNER_AGENT_MCP_PROXY_TARGET || 'http://127.0.0.1:8014',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/meal-planner-agent-mcp/, ''),
        },
        '/api/shopping-agent-mcp': {
          target: env.VITE_SHOPPING_AGENT_MCP_PROXY_TARGET || 'http://127.0.0.1:8024',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/shopping-agent-mcp/, ''),
        },
        '/api/mcp-gateway': {
          target: env.VITE_MCP_GATEWAY_PROXY_TARGET || 'http://127.0.0.1:8051',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/mcp-gateway/, ''),
        },
        '/api/tenant-access': {
          target: env.VITE_TENANT_ACCESS_PROXY_TARGET || 'http://127.0.0.1:8060',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/tenant-access/, ''),
        },
        ...(env.VITE_TENANT_PORTABILITY_PROXY_TARGET ? {
          '/api/tenant-portability': {
            target: env.VITE_TENANT_PORTABILITY_PROXY_TARGET,
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/api\/tenant-portability/, ''),
          },
        } : {}),
        '/api/recipe-agent': {
          target: env.VITE_RECIPE_AGENT_PROXY_TARGET || 'http://127.0.0.1:8303',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/recipe-agent/, ''),
        },
        '/api/ingredient-enrichment-agent': {
          target: env.VITE_INGREDIENT_ENRICHMENT_AGENT_PROXY_TARGET || 'http://127.0.0.1:8036',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/ingredient-enrichment-agent/, ''),
        },
        '/api/recipe': {
          target: env.VITE_RECIPE_PROXY_TARGET || 'http://127.0.0.1:8301',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/recipe/, ''),
        },
        '/api/meal-planner-agent': {
          target: env.VITE_MEAL_PLANNER_AGENT_PROXY_TARGET || 'http://127.0.0.1:8016',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/meal-planner-agent/, ''),
        },
        '/api/meal-planner': {
          target: env.VITE_MEAL_PLANNER_PROXY_TARGET || 'http://127.0.0.1:8010',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/meal-planner/, ''),
        },
        '/api/shopping-agent': {
          target: env.VITE_SHOPPING_AGENT_PROXY_TARGET || 'http://127.0.0.1:8026',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/shopping-agent/, ''),
        },
        '/api/shopping': {
          target: env.VITE_SHOPPING_PROXY_TARGET || 'http://127.0.0.1:8020',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/shopping/, ''),
        },
        '/api/media': {
          target: env.VITE_MEDIA_PROXY_TARGET || 'http://127.0.0.1:8030',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/media/, ''),
        },
        '/api/chat': {
          target: env.VITE_CHAT_AGENT_PROXY_TARGET || 'http://127.0.0.1:8056',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/chat/, ''),
        },
      },
    },
  }
})
