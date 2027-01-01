import { describe, expect, it } from "vitest";
import { projectsAdapter } from "./projects-adapter";
import { storeRequisitionsAdapter } from "./store-requisitions-adapter";
import { deleteProjectIfUnlinked, describeProjectLinks, getProjectLinks } from "./project-lifecycle";

const ADMIN = { id: "u_test_admin", name: "Test Admin" };

async function newProject(name = "Lifecycle test villa") {
  return projectsAdapter.create({ name, location: "Pune, Maharashtra" }, ADMIN);
}

describe("projectsAdapter — edit", () => {
  it("edits the fields that could not be changed before, and clears an optional one", async () => {
    const p = await newProject("Typo vila");
    const updated = await projectsAdapter.update(
      p.id,
      { name: "Typo villa", plotSizeSqft: 1800, builtUpAreaSqft: 2400, startDate: "2027-02-01", expectedCompletionDate: "2027-12-01" },
      ADMIN,
    );
    expect(updated.name).toBe("Typo villa");
    expect(updated.plotSizeSqft).toBe(1800);
    expect(updated.builtUpAreaSqft).toBe(2400);
    expect(updated.startDate).toBe("2027-02-01");
    expect(updated.expectedCompletionDate).toBe("2027-12-01");

    const cleared = await projectsAdapter.update(p.id, { expectedCompletionDate: undefined }, ADMIN);
    expect(cleared.expectedCompletionDate).toBeUndefined();
    expect(cleared.name).toBe("Typo villa");
  });
});

describe("projectsAdapter — archive and restore", () => {
  it("archives with a reason, keeps the project in the full list, and restores it", async () => {
    const p = await newProject();
    const archived = await projectsAdapter.archive(p.id, "Finished and handed over", ADMIN);
    expect(archived.archivedAt).toBeDefined();
    expect(archived.archiveReason).toBe("Finished and handed over");
    expect(archived.archivedByName).toBe("Test Admin");
    // `status` is left alone — archiving is not a lifecycle status.
    expect(archived.status).toBe(p.status);

    // Still there for name lookups in old records.
    expect((await projectsAdapter.list()).some((x) => x.id === p.id)).toBe(true);
    expect((await projectsAdapter.get(p.id))?.archivedAt).toBeDefined();

    const restored = await projectsAdapter.restore(p.id, ADMIN);
    expect(restored.archivedAt).toBeUndefined();
    expect(restored.archiveReason).toBeUndefined();
    expect(restored.archivedBy).toBeUndefined();
  });

  it("refuses a blank reason, a second archive, and restoring a project that is not archived", async () => {
    const p = await newProject();
    await expect(projectsAdapter.archive(p.id, "   ", ADMIN)).rejects.toThrow(/reason/i);
    await projectsAdapter.archive(p.id, "Cancelled", ADMIN);
    await expect(projectsAdapter.archive(p.id, "Again", ADMIN)).rejects.toThrow(/already archived/i);
    await projectsAdapter.restore(p.id, ADMIN);
    await expect(projectsAdapter.restore(p.id, ADMIN)).rejects.toThrow(/not archived/i);
  });
});

describe("project delete — only when nothing is linked", () => {
  it("deletes a project that nothing uses", async () => {
    const p = await newProject();
    const links = await getProjectLinks(p.id);
    expect(links.total).toBe(0);
    await deleteProjectIfUnlinked(p.id, ADMIN);
    expect(await projectsAdapter.get(p.id)).toBeNull();
  });

  it("refuses to delete a project once a record is linked, and names what is linked", async () => {
    const p = await newProject();
    await storeRequisitionsAdapter.create(
      { projectId: p.id, requestDate: "2027-01-05", material: "cement", uom: "bag_50kg", requestedQuantity: 10 },
      ADMIN,
    );
    const links = await getProjectLinks(p.id);
    expect(links.total).toBeGreaterThan(0);
    expect(links.items.some((i) => i.key === "storeRequisitions")).toBe(true);
    expect(describeProjectLinks(links)).toMatch(/material requisition/);

    await expect(deleteProjectIfUnlinked(p.id, ADMIN)).rejects.toThrow(/Archive it instead/);
    expect(await projectsAdapter.get(p.id)).not.toBeNull();
  });

  it("treats a seeded project with real activity as linked", async () => {
    const links = await getProjectLinks("proj_luxury_villa");
    expect(links.total).toBeGreaterThan(0);
  });
});
