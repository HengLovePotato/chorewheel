# Chorewheel documentation

The docs are organised with the [Diátaxis](https://diataxis.fr/) framework: pick the kind
of help you need.

## Tutorials — learning by doing

- [Quick start](../README.md#quick-start): run the stack with Docker and sign in as the demo
  family.
- [Your first rotating chore](../README.md#a-five-minute-tour): a guided tour from the parent's
  and the child's side.

## How-to guides — solving a specific problem

- [Run the app on your phone with Expo Go](../README.md#on-your-phone-expo-go)
- [Run the API and app without Docker](../README.md#local-development)
- [Change the database schema](DATABASE.md#migrations)
- [Regenerate the OpenAPI spec](API.md)
- [Run the browser smoke test and refresh screenshots](../README.md#testing)
- [Publish this repository to GitHub](../PUSHING.md)
- [Contribute a change](../CONTRIBUTING.md)

## Reference — facts to look up

- [API reference](API.md) and the generated [OpenAPI 3.1 spec](openapi.yaml)
- [Database schema, constraints and indexes](DATABASE.md)
- [Configuration and environment variables](../README.md#configuration)
- [Changelog](../CHANGELOG.md)

## Explanation — understanding the design

- [Architecture](ARCHITECTURE.md): C4 context, containers and components, key flows, data
  flow, cross-cutting concerns, deployment and known limitations
- [Architecture decision records](adr/README.md)
- [Security policy and model](../SECURITY.md)

## Diagrams

Mermaid sources live in [`diagrams/`](diagrams/) next to rendered SVGs.

| Diagram | Source | Rendered |
| --- | --- | --- |
| Entity–relationship | [erd.mmd](diagrams/erd.mmd) | [erd.svg](diagrams/erd.svg) |
| Data flow, level 0 | [dfd-level0.mmd](diagrams/dfd-level0.mmd) | [dfd-level0.svg](diagrams/dfd-level0.svg) |
| Data flow, level 1 | [dfd-level1.mmd](diagrams/dfd-level1.mmd) | [dfd-level1.svg](diagrams/dfd-level1.svg) |
| C4 context | [c4-context.mmd](diagrams/c4-context.mmd) | [c4-context.svg](diagrams/c4-context.svg) |
| C4 container | [c4-container.mmd](diagrams/c4-container.mmd) | [c4-container.svg](diagrams/c4-container.svg) |
| C4 component (API) | [c4-component.mmd](diagrams/c4-component.mmd) | [c4-component.svg](diagrams/c4-component.svg) |
| Sequence: sign-in | [sequence-auth.mmd](diagrams/sequence-auth.mmd) | [sequence-auth.svg](diagrams/sequence-auth.svg) |
| Sequence: complete and review | [sequence-review.mmd](diagrams/sequence-review.mmd) | [sequence-review.svg](diagrams/sequence-review.svg) |
| State: task | [task-state.mmd](diagrams/task-state.mmd) | [task-state.svg](diagrams/task-state.svg) |
| State: reward request | [redemption-state.mmd](diagrams/redemption-state.mmd) | [redemption-state.svg](diagrams/redemption-state.svg) |
| Deployment | [deployment.mmd](diagrams/deployment.mmd) | [deployment.svg](diagrams/deployment.svg) |

To re-render after editing a source (Mermaid CLI installed globally, outside the repo):

```bash
npm install -g @mermaid-js/mermaid-cli
cd docs/diagrams
for f in *.mmd; do mmdc -i "$f" -o "${f%.mmd}.svg" -b white -t neutral; done
```
