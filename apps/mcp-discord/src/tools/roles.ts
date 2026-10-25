import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Routes } from "discord.js";
import { z } from "zod";
import { assertCanActOnMember, assertRole, type RolePayload, type Runtime } from "../discord.js";
import { json, run } from "./shared.js";

export function registerRoleTools(server: McpServer, runtime: Runtime): void {
  server.registerTool(
    "create_role",
    {
      description: "Crea un rol en el servidor configurado.",
      inputSchema: {
        name: z.string().min(1).max(100).describe("Nombre del rol"),
        color: z.number().int().min(0).max(16777215).optional().describe("Color decimal"),
        hoist: z.boolean().optional().describe("Mostrar separado en la lista"),
        mentionable: z.boolean().optional().describe("Permitir mencion"),
        permissions: z.string().optional().describe("Permisos como bitfield decimal"),
      },
    },
    ({ name, color, hoist, mentionable, permissions }) =>
      run(async () => {
        const body: Record<string, unknown> = { name };
        if (color !== undefined) body.color = color;
        if (hoist !== undefined) body.hoist = hoist;
        if (mentionable !== undefined) body.mentionable = mentionable;
        if (permissions !== undefined) body.permissions = permissions;
        const role = (await runtime.rest.post(Routes.guildRoles(runtime.guildId), {
          body,
        })) as RolePayload;
        return json({ id: role.id, name: role.name, position: role.position, color: role.color });
      }),
  );

  server.registerTool(
    "edit_role",
    {
      description: "Edita nombre, color, hoist, mencionable o permisos de un rol.",
      inputSchema: {
        role_id: z.string().describe("ID del rol"),
        name: z.string().min(1).max(100).optional().describe("Nuevo nombre"),
        color: z.number().int().min(0).max(16777215).optional().describe("Color decimal"),
        hoist: z.boolean().optional().describe("Mostrar separado en la lista"),
        mentionable: z.boolean().optional().describe("Permitir mencion"),
        permissions: z.string().optional().describe("Permisos como bitfield decimal"),
      },
    },
    ({ role_id, name, color, hoist, mentionable, permissions }) =>
      run(async () => {
        await assertRole(runtime, role_id);
        if (role_id === runtime.guildId) {
          throw new Error("No se puede editar el rol everyone");
        }
        const body: Record<string, unknown> = {};
        if (name !== undefined) body.name = name;
        if (color !== undefined) body.color = color;
        if (hoist !== undefined) body.hoist = hoist;
        if (mentionable !== undefined) body.mentionable = mentionable;
        if (permissions !== undefined) body.permissions = permissions;
        if (Object.keys(body).length === 0) {
          throw new Error("No se indico ningun cambio");
        }
        const role = (await runtime.rest.patch(Routes.guildRole(runtime.guildId, role_id), {
          body,
        })) as RolePayload;
        return json({ id: role.id, name: role.name, color: role.color, position: role.position });
      }),
  );

  server.registerTool(
    "delete_role",
    {
      description: "Borra un rol del servidor configurado. Requiere confirm=true.",
      inputSchema: {
        role_id: z.string().describe("ID del rol"),
        confirm: z.boolean().describe("Debe ser true para ejecutar el borrado"),
      },
    },
    ({ role_id, confirm }) =>
      run(async () => {
        if (!confirm) {
          throw new Error("Borrado cancelado: confirm debe ser true");
        }
        if (role_id === runtime.guildId) {
          throw new Error("No se puede borrar el rol everyone");
        }
        const role = await assertRole(runtime, role_id);
        if (role.managed) {
          throw new Error(`El rol ${role.name} lo gestiona una integracion y no se puede borrar`);
        }
        await runtime.rest.delete(Routes.guildRole(runtime.guildId, role_id));
        return json({ deleted: role_id, name: role.name });
      }),
  );

  server.registerTool(
    "assign_role",
    {
      description: "Asigna un rol a un miembro del servidor configurado.",
      inputSchema: {
        user_id: z.string().describe("ID del usuario"),
        role_id: z.string().describe("ID del rol"),
      },
    },
    ({ user_id, role_id }) =>
      run(async () => {
        await assertCanActOnMember(runtime, user_id);
        const role = await assertRole(runtime, role_id);
        if (role.managed) {
          throw new Error(`El rol ${role.name} lo gestiona una integracion`);
        }
        await runtime.rest.put(Routes.guildMemberRole(runtime.guildId, user_id, role_id));
        return json({ user_id, role_id, role: role.name, action: "asignado" });
      }),
  );

  server.registerTool(
    "remove_role",
    {
      description: "Quita un rol a un miembro del servidor configurado.",
      inputSchema: {
        user_id: z.string().describe("ID del usuario"),
        role_id: z.string().describe("ID del rol"),
      },
    },
    ({ user_id, role_id }) =>
      run(async () => {
        await assertCanActOnMember(runtime, user_id);
        const role = await assertRole(runtime, role_id);
        await runtime.rest.delete(Routes.guildMemberRole(runtime.guildId, user_id, role_id));
        return json({ user_id, role_id, role: role.name, action: "removido" });
      }),
  );
}
