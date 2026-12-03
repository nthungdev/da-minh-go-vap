import type { GlobalConfig } from "payload";
import { onlyRoles } from "@/payload/utils/access-control";
import { revalidatePath } from "@/payload/utils/data";

const Footer: GlobalConfig = {
  slug: "footer",
  access: {
    read: onlyRoles(["admin", "manager"]),
    update: onlyRoles(["admin", "manager"]),
  },
  fields: [
    {
      // Deprecated: replaced by the inline FooterDecorativeWave SVG component.
      // Hidden in admin but kept in schema for compatibility with existing MongoDB documents.
      name: "topFooterDecorativeGraphic",
      type: "upload",
      relationTo: "media",
      admin: {
        hidden: true,
      },
    },
    {
      name: "contact",
      type: "group",
      fields: [
        {
          name: "name",
          type: "text",
          required: true,
          localized: true,
        },
        {
          name: "address",
          type: "text",
          required: true,
          localized: true,
        },
        {
          name: "phone",
          type: "text",
          required: true,
          localized: true,
        },
        {
          name: "email",
          type: "text",
          required: true,
          localized: true,
        },
        {
          name: "marketingEmail",
          type: "text",
          localized: true,
        },
      ],
    },
    {
      name: "externalLinks",
      type: "array",
      fields: [
        {
          name: "name",
          type: "text",
          required: true,
          localized: true,
        },
        {
          name: "url",
          type: "text",
          required: true,
        },
      ],
    },
  ],
  hooks: {
    afterChange: [() => revalidatePath("/")],
  },
};

export default Footer;
