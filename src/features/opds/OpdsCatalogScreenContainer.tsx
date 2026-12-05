import type React from "react";
import { useOpdsCatalog } from "@/hooks/useOpdsCatalog";
import { opdsClient } from "@/services/opdsClient";
import type { NavigationLink } from "@/types/opds";
import { OpdsCatalogScreen } from "./OpdsCatalogScreen";
import { PublicationDetailModal } from "./PublicationDetailModal";
import { SavedCatalogsManager } from "./SavedCatalogsManager";
import { useCatalogConnection } from "./useCatalogConnection";
import { useDownloadRegistry } from "./useDownloadRegistry";
import { useOfflineLibraryState } from "./useOfflineLibraryState";
import { useOpdsScreenOrchestration } from "./useOpdsScreenOrchestration";

const OpdsCatalogScreenContainer: React.FC = () => {
  const connection = useCatalogConnection();
  const offline = useOfflineLibraryState({
    connected: connection.connected,
    catalogUrl: connection.url,
    username: connection.username,
    password: connection.password,
  });
  const downloads = useDownloadRegistry({
    onSettled: offline.refreshLibrarySnapshot,
  });
  const catalogQuery = useOpdsCatalog(
    connection.url,
    connection.username,
    connection.password,
    connection.feedHref,
    connection.connected,
  );
  const changePage = (target: number) => {
    if (target < connection.page) {
      connection.previousPage();
      return;
    }
    const next = catalogQuery.data?.pagination?.next;
    if (next) connection.nextPage(next);
  };
  const search = async (link: NavigationLink, query: string) => {
    const feedUrl = await opdsClient.resolveSearch({
      url: connection.url.trim(),
      username: connection.username,
      password: connection.password,
      search_href: link.href,
      search_type: link.type,
      query,
    });
    connection.openFeed(feedUrl, `Search: ${query}`);
  };
  const orchestration = useOpdsScreenOrchestration({ connection, downloads });

  return (
    <>
      <OpdsCatalogScreen
        url={connection.url}
        onUrlChange={connection.setUrl}
        username={connection.username}
        onUsernameChange={connection.setUsername}
        password={connection.password}
        onPasswordChange={connection.setPassword}
        connected={connection.connected}
        onConnect={connection.connect}
        onDisconnect={orchestration.handleDisconnect}
        catalog={catalogQuery.data}
        loading={catalogQuery.isFetching}
        error={catalogQuery.error?.message ?? null}
        onRetry={() => void catalogQuery.refetch()}
        page={connection.page}
        onPageChange={changePage}
        trail={connection.trail.map((frame, index) => (index === 0 ? "Catalog" : frame.title))}
        onNavigateTo={connection.goToFeed}
        onOpenFeed={connection.openFeed}
        onSearch={search}
        downloadStatuses={downloads.downloadStatuses}
        downloadErrors={downloads.downloadErrors}
        downloadLocalPaths={downloads.downloadLocalPaths}
        downloadProgress={downloads.downloadProgressPercents}
        onDownload={downloads.handleDownload}
        onCancelDownload={downloads.cancelDownload}
        libraryInfoByPublicationId={offline.libraryInfoByPublicationId}
        deletingRevisionId={offline.deletingRevisionId}
        onDeleteLocal={offline.handleDeleteLocal}
        onRefreshLibrary={offline.handleRefreshLibrary}
        onViewDetails={orchestration.openDetail}
        onSaveCatalog={orchestration.handleSaveCatalog}
        credentialNotice={connection.credentialNotice}
        savedCatalogs={
          <SavedCatalogsManager
            onConnectTo={connection.connectToSaved}
            refreshKey={orchestration.savedCatalogsKey}
          />
        }
      />
      {orchestration.detailPublication && (
        <PublicationDetailModal
          publication={orchestration.detailPublication}
          onClose={orchestration.closeDetail}
          catalogUrl={connection.url.trim()}
          transientUsername={connection.username}
          transientPassword={connection.password}
          onDownload={downloads.handleDownload}
          onCancelDownload={() =>
            orchestration.detailPublication &&
            downloads.cancelDownload(orchestration.detailPublication.id)
          }
          downloadStatus={downloads.downloadStatuses[orchestration.detailPublication.id]}
          downloadProgress={downloads.downloadProgressPercents[orchestration.detailPublication.id]}
          downloadErrorMessage={downloads.downloadErrors[orchestration.detailPublication.id]}
          libraryInfo={
            offline.libraryInfoByPublicationId[orchestration.detailPublication.id] ?? null
          }
        />
      )}
    </>
  );
};

export default OpdsCatalogScreenContainer;
