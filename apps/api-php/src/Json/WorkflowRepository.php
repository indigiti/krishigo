<?php
declare(strict_types=1);
namespace KrishiGo\Json;
/** Storage-neutral contract for the existing bounded workflow collections. */
interface WorkflowRepository {
 public function records(string $domain, ?string $owner=null, bool $reviewQueue=false): array;
 public function owned(string $domain,int|string $id,string $owner): array;
 public function create(string $domain,string $owner,array $fields,string $requestKey): array;
 public function review(string $domain,int|string $id,string $decision,?string $reviewer=null,?string $reason=null): array;
 public function deleteOwned(string $domain,int|string $id,string $owner): bool;
 public function ownerPage(string $domain,string $owner,int $page,int $limit): array;
 public function updateOwned(string $domain,int|string $id,string $owner,int $expected,array $fields): array;
 public function health(): array;
}
