import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { Button, Modal, Text, displayAlert } from '../../../components/common';
import { useAuth } from '../../../contexts/AuthContext';
import { deleteFromApi, getApiErrorMessage } from '../../../utils/api';
import { useTrips } from '../../../queries/trips';
import {
  balancesQueryKey,
  expensesQueryKey,
  useBalances,
  useExpenses,
  type Expense,
} from '../../../queries/ledger';
import ErrorDisplay from '../../../components/common/ErrorDisplay/ErrorDisplay';

import BudgetOverview from './BudgetOverview';
import SummaryTable from './SummaryTable';
import BalancesModal from './BalancesModal';
import ExpenseList from './ExpenseList';
import AddExpenseModal from './AddExpenseModal';
import EditExpenseModal from './EditExpenseModal';
import {
  useMutation,
  useQuery,
} from '@tanstack/react-query';
import {
  getFromApi,
  patchToApi,
} from '../../../utils/api';

/** Presents expenses and settlements, with shared modal actions for editable trips.
 * @param props - Read-only and archived states supplied by the trip page.
 * @returns The ledger section, budget sidebar, and applicable expense dialogs.
 */
const LedgerView = ({
  readOnly = false,
  archived = false,
}: {
  readOnly?: boolean;
  archived?: boolean;
}) => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const {
    trips,
    isPending: tripsLoading,
    isError: tripsError,
    refetch: refetchTrips,
  } = useTrips(user?.id, archived);
  const trip = trips.find((item) => item._id === id);
  const {
    data: expenses = [],
    isPending: expensesLoading,
    isError: expensesError,
    refetch: refetchExpenses,
  } = useExpenses(id);
  const {
    data: balances = [],
    isPending: balancesLoading,
    isError: balancesError,
    refetch: refetchBalances,
  } = useBalances(id);

  const [expenseToDelete, setExpenseToDelete] = useState<Expense | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isDeletingExpense, setIsDeletingExpense] = useState(false);
  const [expenseToEdit, setExpenseToEdit] = useState<Expense | null>(null);
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [balancesExpanded, setBalancesExpanded] = useState(false);

  /** Removes a confirmed expense and refreshes the ledger and linked itinerary costs.
   * @returns A promise that settles when deletion and cache refreshes finish.
   */
  const handleDeleteExpense = async () => {
    if (readOnly || !expenseToDelete || isDeletingExpense) return;
    setIsDeletingExpense(true);
    try {
      await deleteFromApi(`/api/ledger/expenses/${expenseToDelete._id}`);
      // Invalidate both so the list shrinks and the balances recalculate instantly
      await queryClient.invalidateQueries({
        queryKey: expensesQueryKey(id ?? ''),
      });
      await queryClient.invalidateQueries({
        queryKey: balancesQueryKey(id ?? ''),
      });
      await queryClient.invalidateQueries({ queryKey: ['events'] });
      setDeleteModalOpen(false);
    } catch (error) {
      displayAlert({
        message: getApiErrorMessage(error, 'Could not delete the expense.'),
        tone: 'error',
      });
    } finally {
      setIsDeletingExpense(false);
    }
  };

  if (!id)
    return (
      <div className="col-span-full flex min-h-[calc(100dvh-9rem)] flex-col items-center justify-center gap-6 text-center">
        <ErrorDisplay message="Trip not found." />
      </div>
    );

  const travelers = trip?.travelers ?? [];
  const LEDGER_MASK = 1 << 5;

  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  const onboarding = useQuery({
    queryKey: ['onboarding-status', user?.id],
    queryFn: () => getFromApi<{ status: number }>('/users/onboarding'),
    enabled: Boolean(user?.id) && !readOnly && !archived,
  });

  const onboardingCompleted =
    onboarding.data?.status !== undefined &&
    (onboarding.data.status & LEDGER_MASK) === LEDGER_MASK;

  const onboardingOpen =
    Boolean(user?.id) &&
    !readOnly &&
    !archived &&
    !onboarding.isPending &&
    !onboarding.isError &&
    onboarding.data !== undefined &&
    !onboardingCompleted;

  const completeOnboarding = useMutation({
    mutationFn: () =>
      patchToApi<{ status: number }, { mask: number }>(
        '/users/onboarding',
        { mask: LEDGER_MASK },
      ),
    onSuccess: (result) => {
      queryClient.setQueryData(['onboarding-status', user?.id], result);
      setOnboardingError(null);
    },
    onError: (error) => {
      setOnboardingError(
        getApiErrorMessage(error, 'Failed to save tutorial progress.'),
      );
    },
  });

  return (
    <>
      {/* Main Column: Expenses */}
      <section
        aria-labelledby="ledger-heading"
        className="min-w-0 text-on-surface"
      >
        <header className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <Text
            as="h2"
            data-cy="trip-section-ledger"
            id="ledger-heading"
            variant="display"
          >
            {archived ? 'Archived Ledger' : 'Ledger'}
          </Text>
          {!readOnly && (
            <Button
              leadingIcon={<Plus aria-hidden size={18} />}
              onClick={() => setIsAddingExpense(true)}
              disabled={travelers.length === 0}
              data-cy="add-expense"
            >
              Add expense
            </Button>
          )}
        </header>

        {expensesError && (
          <div className="flex flex-col items-center gap-4 rounded-panel bg-surface-container-low p-8 text-center">
            <ErrorDisplay message="Could not load expenses." />
            <Button size="sm" onClick={() => void refetchExpenses()}>
              Retry
            </Button>
          </div>
        )}

        {!expensesError && (
          <ExpenseList
            expenses={expenses}
            travelers={travelers}
            loading={expensesLoading}
            readOnly={readOnly}
            onEdit={(expense: Expense) => setExpenseToEdit(expense)}
            onDelete={(expense: Expense) => {
              setExpenseToDelete(expense);
              setDeleteModalOpen(true);
            }}
          />
        )}
      </section>

      {/* Sidebar Column: Budget & Balances */}
      <aside className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-8 lg:self-start">
        <BudgetOverview
          tripId={id}
          initialBudget={trip?.budget ?? 0}
          expenses={expenses}
          readOnly={readOnly}
          loading={tripsLoading || expensesLoading}
          error={tripsError || expensesError}
          onRetry={() => {
            void refetchTrips();
            void refetchExpenses();
          }}
        />

        <SummaryTable
          balances={balances}
          travelers={travelers}
          currentUserId={user?.id}
          loading={balancesLoading}
          error={balancesError}
          onRetry={() => void refetchBalances()}
          onExpand={() => setBalancesExpanded(true)}
        />
      </aside>

      <BalancesModal
        open={balancesExpanded}
        onClose={() => setBalancesExpanded(false)}
        balances={balances}
        travelers={travelers}
        currentUserId={user?.id}
      />

      {!readOnly && isAddingExpense && (
        <AddExpenseModal
          tripId={id}
          travelers={travelers}
          onClose={() => setIsAddingExpense(false)}
        />
      )}

      {/* Deletion Modal */}
      {!readOnly && expenseToDelete && (
        <Modal
          data-cy="delete-expense-dialog"
          open={deleteModalOpen}
          title="Delete expense?"
          onClose={() => {
            if (!isDeletingExpense) setExpenseToDelete(null);
          }}
          onExited={() => setExpenseToDelete(null)}
          dismissDisabled={isDeletingExpense}
          footer={(requestClose) => (
            <>
              <Button
                variant="secondary"
                disabled={isDeletingExpense}
                onClick={requestClose}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={isDeletingExpense}
                onClick={() => void handleDeleteExpense()}
              >
                {isDeletingExpense ? 'Deleting...' : 'Delete expense'}
              </Button>
            </>
          )}
        >
          <Text>
            This expense will be permanently removed, and all member balances
            will be recalculated.
          </Text>
        </Modal>
      )}
      {!readOnly && expenseToEdit && (
        <EditExpenseModal
          key={expenseToEdit._id}
          open={!!expenseToEdit}
          expense={expenseToEdit}
          tripId={id}
          travelers={travelers}
          onClose={() => setExpenseToEdit(null)}
        />
      )}
      {onboardingOpen && (
        <Modal
          open={onboardingOpen}
          title="Your trip ledger"
          onClose={() => completeOnboarding.mutate()}
          dismissDisabled={completeOnboarding.isPending}
          footer={(requestClose) => (
            <Button
              disabled={completeOnboarding.isPending}
              onClick={requestClose}
            >
              {completeOnboarding.isPending ? 'Saving...' : 'Got it'}
            </Button>
          )}
        >
          <div className="space-y-3">
            <Text>
              Keep track of your group's spending throughout the trip using the
              Ledger.
            </Text>

            <ul className="list-disc space-y-2 pl-5 text-sm text-on-surface-variant">
              <li>
                <strong>Add expenses:</strong> Record purchases and specify who paid and who
                participated.
              </li>
              <li>
                <strong>Set a budget:</strong> Establish a trip budget and monitor your spending.
              </li>
              <li>
                <strong>Track balances:</strong> View a running ledger showing who owes money
                and who is owed money.
              </li>
            </ul>

            <Text>
              The ledger automatically calculates everyone's balances as expenses
              are added, making it easier to settle up with your travel group.
            </Text>

            {onboardingError && (
              <Text color="error" role="alert">
                {onboardingError}
              </Text>
            )}
          </div>
        </Modal>
      )}
    </>
  );
};

export default LedgerView;
